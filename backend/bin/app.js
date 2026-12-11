#!/usr/bin/env node
// Dentomic backend. Everything is deployed to Europe (London), eu-west-2, in the dentomic-prod account.
const cdk = require("aws-cdk-lib");
const { EmailStack } = require("../lib/email-stack");
const { AppStack } = require("../lib/app-stack");

const app = new cdk.App();
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: "eu-west-2" };
// -c stage=production (default) or -c stage=staging. Each stage's settings live in cdk.json under "stages".
const stageName = app.node.tryGetContext("stage") || "production";
const stage = (app.node.tryGetContext("stages") || {})[stageName];
if (!stage) throw new Error(`Unknown stage "${stageName}"`);
const ctx = (k) => (stage[k] !== undefined ? stage[k] : app.node.tryGetContext(k));

// Step 1 (production only): the sending domain for login codes.
if (ctx("sesEnabled") !== false) new EmailStack(app, "DentomicEmail", { env, domainName: ctx("domainName") });

new AppStack(app, "DentomicApp", {
  env,
  terminationProtection: stageName === "production", // the production stack cannot be deleted by mistake
  domainName: ctx("domainName"),
  fromEmail: ctx("fromEmail"),
  authDomainPrefix: ctx("authDomainPrefix"),
  appOrigins: ctx("appOrigins"),
  allowSignUp: ctx("allowSignUp") === true,
  sesEnabled: ctx("sesEnabled") !== false,
  transcriptionProvider: ctx("transcriptionProvider"),
  sonioxSecretId: ctx("sonioxSecretId"),
  speechmaticsSecretId: ctx("speechmaticsSecretId"),
  pilotFeatures: ctx("pilotFeatures"),
  models: {
    write: ctx("modelWrite"), check: ctx("modelCheck"), quick: ctx("modelQuick"), document: ctx("modelDocument"),
    lens: ctx("modelLens"), coach: ctx("modelCoach"), best: ctx("modelBest"),
  },
  speechmatics: { model: ctx("speechmaticsModel"), language: ctx("speechmaticsLanguage") },
});
