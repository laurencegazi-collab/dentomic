const path = require("path");
const cdk = require("aws-cdk-lib");
const { Duration, RemovalPolicy, CfnOutput } = cdk;
const cognito = require("aws-cdk-lib/aws-cognito");
const dynamodb = require("aws-cdk-lib/aws-dynamodb");
const s3 = require("aws-cdk-lib/aws-s3");
const lambda = require("aws-cdk-lib/aws-lambda");
const { NodejsFunction, OutputFormat } = require("aws-cdk-lib/aws-lambda-nodejs");
const logs = require("aws-cdk-lib/aws-logs");
const iam = require("aws-cdk-lib/aws-iam");
const secretsmanager = require("aws-cdk-lib/aws-secretsmanager");
const events = require("aws-cdk-lib/aws-events");
const targets = require("aws-cdk-lib/aws-events-targets");
const apigw = require("aws-cdk-lib/aws-apigatewayv2");
const { HttpLambdaIntegration } = require("aws-cdk-lib/aws-apigatewayv2-integrations");
const { HttpJwtAuthorizer } = require("aws-cdk-lib/aws-apigatewayv2-authorizers");

const L = (...p) => path.join(__dirname, "..", "lambda", ...p);

class AppStack extends cdk.Stack {
  constructor(scope, id, props) {
    super(scope, id, props);
    const { domainName, fromEmail, authDomainPrefix, appOrigins, models, speechmatics, allowSignUp, sesEnabled = true, transcriptionProvider = "speechmatics", sonioxSecretId, pilotFeatures = "", speechmaticsSecretId = "dentomic/speechmatics" } = props;

    // ---------- Sign-in: Cognito user pool (London) ----------
    // Password + a second step: an emailed 6-digit code by default, or an authenticator app if the clinician prefers.
    const userPool = new cognito.UserPool(this, "Clinicians", {
      userPoolName: "dentomic-clinicians",
      featurePlan: cognito.FeaturePlan.ESSENTIALS, // needed for email codes as the second step
      selfSignUpEnabled: !!allowSignUp, // closed until launch: accounts are created by hand in the Cognito console
      signInAliases: { email: true },
      autoVerify: { email: true },
      keepOriginal: { email: true },
      standardAttributes: {
        email: { required: true, mutable: true },
        fullname: { required: false, mutable: true },
      },
      customAttributes: {
        gdcNumber: new cognito.StringAttribute({ minLen: 1, maxLen: 20, mutable: true }),
        practice: new cognito.StringAttribute({ minLen: 1, maxLen: 200, mutable: true }),
      },
      passwordPolicy: { minLength: 12, requireLowercase: true, requireUppercase: true, requireDigits: true, requireSymbols: false, tempPasswordValidity: Duration.days(3) },
      mfa: cognito.Mfa.REQUIRED,
      // Emailed codes need SES; staging (no SES domain) uses authenticator apps only.
      mfaSecondFactor: { sms: false, otp: true, email: !!sesEnabled },
      accountRecovery: cognito.AccountRecovery.NONE,
      email: sesEnabled ? cognito.UserPoolEmail.withSES({
        fromEmail,
        fromName: "dentomic",
        sesRegion: "eu-west-2",
        sesVerifiedDomain: domainName,
      }) : cognito.UserPoolEmail.withCognito(),
      userVerification: {
        emailSubject: "Your dentomic verification code",
        emailBody: "Your dentomic verification code is {####}. It expires in 24 hours. If you didn't ask for this, ignore this email.",
        emailStyle: cognito.VerificationEmailStyle.CODE,
      },
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const authDomain = userPool.addDomain("Login", {
      cognitoDomain: { domainPrefix: authDomainPrefix },
      managedLoginVersion: cognito.ManagedLoginVersion.NEWER_MANAGED_LOGIN,
    });

    const callbackUrls = appOrigins.map((o) => o.replace(/\/$/, "") + "/");
    const client = userPool.addClient("WebApp", {
      userPoolClientName: "dentomic-web",
      generateSecret: false,
      authFlows: { userSrp: true },
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE],
        callbackUrls,
        logoutUrls: callbackUrls,
      },
      supportedIdentityProviders: [cognito.UserPoolClientIdentityProvider.COGNITO],
      accessTokenValidity: Duration.minutes(60),
      idTokenValidity: Duration.minutes(60),
      refreshTokenValidity: Duration.days(30), // trusted devices stay signed in for up to 30 days
      enableTokenRevocation: true,
      preventUserExistenceErrors: true,
    });

    new cognito.CfnManagedLoginBranding(this, "LoginBranding", {
      userPoolId: userPool.userPoolId,
      clientId: client.userPoolClientId,
      useCognitoProvidedValues: true,
    });

    // ---------- Storage ----------
    // One table for each clinician's notes, settings and templates. Notes carry a 7-day expiry.
    const table = new dynamodb.Table(this, "Docs", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      timeToLiveAttribute: "expiresAt",
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true, recoveryPeriodInDays: 7 },
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // Consultation audio: uploaded in chunks straight from the browser, kept with its session so the clinician
    // can play it back while checking the note, deleted with the note, and never kept longer than 7 days.
    const audio = new s3.Bucket(this, "Audio", {
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      minimumTLSVersion: 1.2,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      lifecycleRules: [
        { id: "delete-after-7-days", tagFilters: { retention: "audio" }, expiration: Duration.days(7) },
        { id: "expire-tombstones", prefix: "_control/tomb/", expiration: Duration.days(7) },
        { id: "abort-incomplete", abortIncompleteMultipartUploadAfter: Duration.days(1) },
      ],
      cors: [{ allowedMethods: [s3.HttpMethods.PUT, s3.HttpMethods.GET], allowedOrigins: appOrigins, allowedHeaders: ["content-type"], maxAge: 3000 }],
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const smSecret = secretsmanager.Secret.fromSecretNameV2(this, "SpeechmaticsKey", speechmaticsSecretId);

    // ---------- Functions ----------
    // CloudWatch retention, set per function and matched to what is live in AWS.
    // Short where the logs are operational only; a year where they are the audit trail for access and deletion.
    const LOG_RETENTION = {
      Ai: logs.RetentionDays.ONE_MONTH,
      Transcribe: logs.RetentionDays.ONE_MONTH,
      Data: logs.RetentionDays.ONE_YEAR,
      Purge: logs.RetentionDays.ONE_YEAR,
      Recording: logs.RetentionDays.ONE_MONTH,
    };
    const fn = (name, entry, extra = {}) => new NodejsFunction(this, name, {
      entry,
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.seconds(30),
      logGroup: new logs.LogGroup(this, `${name}Logs`, { retention: LOG_RETENTION[name] || logs.RetentionDays.ONE_MONTH, removalPolicy: RemovalPolicy.RETAIN }),
      bundling: {
        format: OutputFormat.ESM, minify: true, sourceMap: false, target: "node22", mainFields: ["module", "main"],
        externalModules: [], // bundle pinned SDK versions rather than rely on the runtime's
        banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
      },
      ...extra,
    });

    const entitlements = new dynamodb.Table(this, "Entitlements", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      timeToLiveAttribute: "expiresAt",
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true, recoveryPeriodInDays: 7 },
      deletionProtection: true, removalPolicy: RemovalPolicy.RETAIN,
    });
    new CfnOutput(this, "EntitlementsTable", { value: entitlements.tableName });
    const aiFn = fn("Ai", L("ai", "index.mjs"), {
      timeout: Duration.minutes(5),
      environment: {
        USER_POOL_ID: userPool.userPoolId,
        CLIENT_ID: client.userPoolClientId,
        ENTITLEMENTS_TABLE: entitlements.tableName,
        MODEL_WRITE: models.write,
        MODEL_CHECK: models.check,
        MODEL_QUICK: models.quick,
        MODEL_DOCUMENT: models.document,
        MODEL_LENS: models.lens,
        MODEL_COACH: models.coach,
        MODEL_BEST: models.best,
        PILOT_FEATURES: pilotFeatures,
      },
    });
    // Bedrock. A model id starting "eu." is an EU cross-region inference profile (processing anywhere in the EU);
    // any other id is a foundation model invoked in London only. The pilot uses London only.
    const modelIds = [...new Set(Object.values(models))];
    aiFn.addToRolePolicy(new iam.PolicyStatement({
      actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
      resources: modelIds.flatMap(m => m.startsWith("eu.")
        ? [`arn:aws:bedrock:eu-west-2:${this.account}:inference-profile/${m}`,
           ...["eu-west-2", "eu-west-1", "eu-west-3", "eu-central-1", "eu-north-1", "eu-south-1", "eu-south-2"].map(r => `arn:aws:bedrock:${r}::foundation-model/${m.replace(/^eu\./, "")}`)]
        : [`arn:aws:bedrock:eu-west-2::foundation-model/${m}`]),
    }));
    aiFn.addToRolePolicy(new iam.PolicyStatement({ actions: ["dynamodb:GetItem", "dynamodb:UpdateItem"], resources: [entitlements.tableArn] }));
    const aiUrl = aiFn.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.NONE, // the sign-in token is checked inside the function
      invokeMode: lambda.InvokeMode.RESPONSE_STREAM,
      cors: { allowedOrigins: appOrigins, allowedMethods: [lambda.HttpMethod.POST], allowedHeaders: ["authorization", "content-type"], maxAge: Duration.hours(1) },
    });

    const transcribeFn = fn("Transcribe", L("transcribe", "index.mjs"), {
      environment: {
        BUCKET: audio.bucketName,
        SECRET_ID: "dentomic/speechmatics",
        SM_BASE: "https://eu1.asr.api.speechmatics.com/v2",
        SM_MODEL: speechmatics.model,
        SM_LANGUAGE: speechmatics.language,
        SM_RT_KEY_URL: "https://mp.speechmatics.com/v1/api_keys?type=rt",
      },
    });
    audio.grantPut(transcribeFn);
    audio.grantRead(transcribeFn);
    audio.grantDelete(transcribeFn);
    smSecret.grantRead(transcribeFn);

    const dataFn = fn("Data", L("data", "index.mjs"), { environment: { TABLE: table.tableName, BUCKET: audio.bucketName } });
    table.grantReadWriteData(dataFn);
    audio.grantRead(dataFn);
    audio.grantDelete(dataFn);
    // Writes the deleted-session marker that stops a late chunk upload, and queues supplier
    // cleanup for the nightly run. No Speechmatics key: this function only leaves a note.
    dataFn.addToRolePolicy(new iam.PolicyStatement({ actions: ["s3:PutObject"], resources: [audio.arnForObjects("_control/*")] }));

    // Backstop for the 7-day rule: DynamoDB's own expiry can lag, so this deletes anything overdue every
    // night. It also sweeps up audio with no live record naming it, and Speechmatics jobs left behind by
    // abandoned or failed chunks. Invoke with {"dryRun": true} to report without deleting.
    const purgeFn = fn("Purge", L("purge", "index.mjs"), {
      timeout: Duration.minutes(15),
      environment: {
        TABLE: table.tableName,
        BUCKET: audio.bucketName,
        SECRET_ID: "dentomic/speechmatics",
        SM_BASE: "https://eu1.asr.api.speechmatics.com/v2",
        ORPHAN_MIN_AGE_HOURS: "24",
        SM_JOB_MAX_AGE_MINUTES: "120",
      },
    });
    table.grantReadWriteData(purgeFn);
    audio.grantRead(purgeFn);
    audio.grantDelete(purgeFn);
    purgeFn.addToRolePolicy(new iam.PolicyStatement({ actions: ["s3:PutObject"], resources: [audio.arnForObjects("_control/*")] })); // re-queues a supplier delete that is still failing
    smSecret.grantRead(purgeFn);
    new events.Rule(this, "NightlyPurge", {
      schedule: events.Schedule.cron({ minute: "15", hour: "2" }),
      targets: [new targets.LambdaFunction(purgeFn, { event: events.RuleTargetInput.fromObject({ scheduled: true, mode: "nightly" }) })],
    });

    new events.Rule(this, "HourlySupplierCleanup", {
      schedule: events.Schedule.cron({ minute: "45" }),
      targets: [new targets.LambdaFunction(purgeFn, { event: events.RuleTargetInput.fromObject({ scheduled: true, mode: "supplier" }) })],
    });

    // ---------- Operational alerts (carried over from the live 2 Dec stack) ----------
    // A scheduled run that succeeds logs a heartbeat; a missing heartbeat or a failed clean-up alerts by email.
    const cw = require("aws-cdk-lib/aws-cloudwatch");
    const cwActions = require("aws-cdk-lib/aws-cloudwatch-actions");
    const sns = require("aws-cdk-lib/aws-sns");
    const kms = require("aws-cdk-lib/aws-kms");
    const alertsKey = new kms.Key(this, "OperationalAlertsKey", { description: "Dentomic operational notification encryption", enableKeyRotation: true, removalPolicy: RemovalPolicy.RETAIN });
    alertsKey.addToResourcePolicy(new iam.PolicyStatement({ principals: [new iam.ServicePrincipal("cloudwatch.amazonaws.com")], actions: ["kms:Decrypt", "kms:GenerateDataKey*"], resources: ["*"] }));
    const alerts = new sns.Topic(this, "OperationalAlerts", { topicName: props.alertsTopicName || "dentomic-operational-alerts", displayName: "Dentomic Operational Alerts", masterKey: alertsKey });
    alerts.addToResourcePolicy(new iam.PolicyStatement({
      principals: [new iam.ServicePrincipal("cloudwatch.amazonaws.com")], actions: ["sns:Publish"], resources: [alerts.topicArn],
      conditions: { StringEquals: { "aws:SourceAccount": this.account }, ArnLike: { "aws:SourceArn": `arn:aws:cloudwatch:${this.region}:${this.account}:alarm:DentomicApp-*` } },
    }));
    new CfnOutput(this, "OperationalAlertsTopicArn", { value: alerts.topicArn });
    const toAlerts = new cwActions.SnsAction(alerts);
    const metricOf = (id, pattern, name) => new logs.MetricFilter(this, id, {
      logGroup: purgeFn.logGroup, filterPattern: logs.FilterPattern.literal(pattern),
      metricNamespace: "Dentomic/Retention", metricName: name, metricValue: "1",
    }).metric({ period: Duration.hours(1), statistic: "Sum" });
    const cleanupFailures = metricOf("SupplierCleanupFailures", '"cleanup_failed" "retentionAlert"', "CleanupFailure");
    // Capacity alarms (11 Dec): the account allows 10 Lambda runs at once and London Sonnet 5 requests a minute.
    // An email when either limit turns requests away, so a clinician's failed draft is never silent.
    new cw.Alarm(this, "LambdaThrottleAlarm", {
      alarmDescription: "dentomic: AWS Lambda turned requests away (account concurrency limit). Raise the Lambda concurrency quota.",
      metric: new cw.Metric({ namespace: "AWS/Lambda", metricName: "Throttles", statistic: "Sum", period: Duration.minutes(5) }),
      threshold: 0, comparisonOperator: cw.ComparisonOperator.GREATER_THAN_THRESHOLD, evaluationPeriods: 1, treatMissingData: cw.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(toAlerts);
    for (const modelId of [...new Set(modelIds)]) {
      new cw.Alarm(this, `BedrockThrottle${modelId.replace(/[^A-Za-z0-9]/g, "")}`, {
        alarmDescription: `dentomic: Bedrock throttled ${modelId} more than 5 times in 5 minutes (London request limit). Drafts are retried, but clinicians may wait.`,
        metric: new cw.Metric({ namespace: "AWS/Bedrock", metricName: "InvocationThrottles", dimensionsMap: { ModelId: modelId }, statistic: "Sum", period: Duration.minutes(5) }),
        threshold: 5, comparisonOperator: cw.ComparisonOperator.GREATER_THAN_THRESHOLD, evaluationPeriods: 1, treatMissingData: cw.TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(toAlerts);
    }
    new cw.Alarm(this, "SupplierCleanupAlarm", {
      metric: cleanupFailures, threshold: 1, evaluationPeriods: 1,
      comparisonOperator: cw.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      treatMissingData: cw.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(toAlerts);
    new cw.Alarm(this, "HourlySupplierMissingAlarm", {
      alarmDescription: "No successful HourlySupplier cleanup heartbeat",
      metric: metricOf("HourlySupplierHeartbeat", '"heartbeat" "hourly_supplier_success"', "HourlySupplierSuccess"),
      threshold: 1, evaluationPeriods: 2, datapointsToAlarm: 2,
      comparisonOperator: cw.ComparisonOperator.LESS_THAN_THRESHOLD, treatMissingData: cw.TreatMissingData.BREACHING,
    }).addAlarmAction(toAlerts);
    new cw.Alarm(this, "NightlyPurgeMissingAlarm", {
      alarmDescription: "No successful NightlyPurge cleanup heartbeat",
      metric: metricOf("NightlyPurgeHeartbeat", '"heartbeat" "nightly_purge_success"', "NightlyPurgeSuccess"),
      threshold: 1, evaluationPeriods: 26, datapointsToAlarm: 26,
      comparisonOperator: cw.ComparisonOperator.LESS_THAN_THRESHOLD, treatMissingData: cw.TreatMissingData.BREACHING,
    }).addAlarmAction(toAlerts);
    // ---------- API (data and transcription) ----------
    const authorizer = new HttpJwtAuthorizer("CognitoJwt", `https://cognito-idp.${this.region}.amazonaws.com/${userPool.userPoolId}`, {
      jwtAudience: [client.userPoolClientId],
    });
    const api = new apigw.HttpApi(this, "Api", {
      apiName: "dentomic-api",
      corsPreflight: {
        allowOrigins: appOrigins,
        allowMethods: [apigw.CorsHttpMethod.GET, apigw.CorsHttpMethod.POST, apigw.CorsHttpMethod.PUT, apigw.CorsHttpMethod.DELETE],
        allowHeaders: ["authorization", "content-type"],
        maxAge: Duration.hours(1),
      },
      defaultAuthorizer: authorizer,
    });
    const stage = api.defaultStage.node.defaultChild;
    stage.defaultRouteSettings = { throttlingRateLimit: 20, throttlingBurstLimit: 40 };
    // Security access log for the API: who called which route, when, and the result. Never request or response
    // bodies (HTTP API access logs cannot contain them), so no patient content. Kept 12 months like other security logs.
    const apiAccessLogs = new logs.LogGroup(this, "ApiAccessLogs", { retention: logs.RetentionDays.ONE_YEAR, removalPolicy: cdk.RemovalPolicy.RETAIN });
    stage.accessLogSettings = {
      destinationArn: apiAccessLogs.logGroupArn,
      format: JSON.stringify({ requestId: "$context.requestId", time: "$context.requestTime", ip: "$context.identity.sourceIp",
        method: "$context.httpMethod", route: "$context.routeKey", status: "$context.status", user: "$context.authorizer.claims.sub",
        latencyMs: "$context.responseLatency", authError: "$context.authorizer.error", integrationError: "$context.integrationErrorMessage" }),
    };

    const dataInt = new HttpLambdaIntegration("DataInt", dataFn);
    const trInt = new HttpLambdaIntegration("TranscribeInt", transcribeFn);
    api.addRoutes({ path: "/data/{col}", methods: [apigw.HttpMethod.GET, apigw.HttpMethod.POST], integration: dataInt });
    api.addRoutes({ path: "/data/{col}/{id}", methods: [apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE], integration: dataInt });
    api.addRoutes({ path: "/transcribe/upload", methods: [apigw.HttpMethod.POST], integration: trInt });
    api.addRoutes({ path: "/transcribe/start", methods: [apigw.HttpMethod.POST], integration: trInt });
    api.addRoutes({ path: "/transcribe/rt-token", methods: [apigw.HttpMethod.POST], integration: trInt });
    api.addRoutes({ path: "/transcribe/{jobId}", methods: [apigw.HttpMethod.GET, apigw.HttpMethod.DELETE], integration: trInt });
    api.addRoutes({ path: "/audio/{sessionId}", methods: [apigw.HttpMethod.GET, apigw.HttpMethod.DELETE], integration: trInt });

    // Live transcription with Soniox (EU): the browser gets a single-use key and streams directly to Soniox.
    if (sonioxSecretId) {
      const recordingFn = fn("Recording", L("recording", "index.mjs"), {
        environment: {
          ENTITLEMENTS_TABLE: entitlements.tableName,
          SONIOX_SECRET_ID: sonioxSecretId,
          TRANSCRIPTION_PROVIDER: transcriptionProvider,
          MAX_SESSION_SECONDS: "5400",
          GRANTS_PER_DAY: "60",
        },
      });
      secretsmanager.Secret.fromSecretNameV2(this, "SonioxKey", sonioxSecretId).grantRead(recordingFn);
      recordingFn.addToRolePolicy(new iam.PolicyStatement({ actions: ["dynamodb:GetItem", "dynamodb:UpdateItem"], resources: [entitlements.tableArn] }));
      api.addRoutes({ path: "/recording/{sessionId}/{op}", methods: [apigw.HttpMethod.POST], integration: new HttpLambdaIntegration("RecordingInt", recordingFn) });
    }

    // ---------- Values the web app needs ----------
    new CfnOutput(this, "Region", { value: this.region });
    new CfnOutput(this, "UserPoolId", { value: userPool.userPoolId });
    new CfnOutput(this, "ClientId", { value: client.userPoolClientId });
    new CfnOutput(this, "AuthDomain", { value: `https://${authDomain.domainName}.auth.${this.region}.amazoncognito.com` });
    new CfnOutput(this, "ApiUrl", { value: api.apiEndpoint });
    new CfnOutput(this, "AiUrl", { value: aiUrl.url });
    new CfnOutput(this, "Transcription", { value: transcriptionProvider });
  }
}
module.exports = { AppStack };
