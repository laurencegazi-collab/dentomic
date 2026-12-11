#!/usr/bin/env node
// Dentomic backend. Everything is deployed to Europe (London), eu-west-2, in the dentomic-prod account.
const cdk = require("aws-cdk-lib");
const { EmailStack } = require("../lib/email-stack");
const { AppStack } = require("../lib/app-stack");

const app = new cdk.App();
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: "eu-west-2" };

// Step 1: the sending domain for login codes. Deploy first, then add the DKIM records it prints to Squarespace.
new EmailStack(app, "DentomicEmail", { env, domainName: app.node.tryGetContext("domainName") });

// Step 2: everything else. Deploy once SES shows dentomic.co.uk as "Verified".
new AppStack(app, "DentomicApp", {
  env,
  domainName: app.node.tryGetContext("domainName"),
  fromEmail: app.node.tryGetContext("fromEmail"),
  authDomainPrefix: app.node.tryGetContext("authDomainPrefix"),
  appOrigins: app.node.tryGetContext("appOrigins"),
  allowSignUp: app.node.tryGetContext("allowSignUp") === true || app.node.tryGetContext("allowSignUp") === "true",
  models: {
    write: app.node.tryGetContext("modelWrite"),
    check: app.node.tryGetContext("modelCheck"),
    quick: app.node.tryGetContext("modelQuick"),
    document: app.node.tryGetContext("modelDocument"),
    lens: app.node.tryGetContext("modelLens"),
    coach: app.node.tryGetContext("modelCoach"),
    best: app.node.tryGetContext("modelBest"),
  },
  speechmatics: {
    model: app.node.tryGetContext("speechmaticsModel"),
    language: app.node.tryGetContext("speechmaticsLanguage"),
  },
});
