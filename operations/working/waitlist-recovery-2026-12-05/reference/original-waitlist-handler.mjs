// Dentomic waitlist endpoint.
// Stores the address in DynamoDB and notifies hello@dentomic.co.uk through SNS.
// Runtime: nodejs22.x. Both SDK clients below ship with the runtime.

import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";

const REGION = process.env.AWS_REGION || "eu-west-2";
const TABLE = process.env.TABLE_NAME || "dentomic-waitlist";
const TOPIC = process.env.TOPIC_ARN;
const ORIGIN = process.env.ALLOWED_ORIGIN || "https://dentomic.co.uk";

const ddb = new DynamoDBClient({ region: REGION });
const sns = new SNSClient({ region: REGION });

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
};

const reply = (code, body) => ({
  statusCode: code,
  headers,
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  const method =
    event?.requestContext?.http?.method || event?.httpMethod || "POST";

  if (method === "OPTIONS") return { statusCode: 204, headers, body: "" };
  if (method !== "POST") return reply(405, { error: "method_not_allowed" });

  let payload;
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body || "", "base64").toString("utf8")
      : event.body || "{}";
    payload = JSON.parse(raw);
  } catch {
    return reply(400, { error: "bad_json" });
  }

  const email = String(payload.email || "").trim().toLowerCase();
  const source = String(payload.source || "").slice(0, 120);

  // Never log the address itself: it is personal data and CloudWatch is not
  // where it should live. Failures are logged by shape, not by content.
  if (!EMAIL.test(email) || email.length > 254) {
    return reply(400, { error: "invalid_email" });
  }

  const now = new Date().toISOString();

  try {
    await ddb.send(
      new PutItemCommand({
        TableName: TABLE,
        Item: {
          email: { S: email },
          joinedAt: { S: now },
          source: { S: source || "unknown" },
        },
        // Keep the first join date if they submit twice.
        ConditionExpression: "attribute_not_exists(email)",
      })
    );
  } catch (err) {
    if (err?.name !== "ConditionalCheckFailedException") {
      console.error("ddb_put_failed", err?.name || "unknown");
      return reply(500, { error: "store_failed" });
    }
    // Already on the list. Treat as success for the visitor, and do not
    // send a second notification.
    return reply(200, { ok: true, already: true });
  }

  if (TOPIC) {
    try {
      await sns.send(
        new PublishCommand({
          TopicArn: TOPIC,
          Subject: "Dentomic waitlist: new signup",
          Message:
            `A new address joined the Dentomic waitlist.\n\n` +
            `Email:  ${email}\n` +
            `Source: ${source || "unknown"}\n` +
            `Time:   ${now}\n`,
        })
      );
    } catch (err) {
      // The address is stored, which is the part that matters. Do not fail
      // the visitor's request because the notification did not go out.
      console.error("sns_publish_failed", err?.name || "unknown");
    }
  }

  return reply(200, { ok: true });
};
