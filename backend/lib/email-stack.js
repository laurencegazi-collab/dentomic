const cdk = require("aws-cdk-lib");
const ses = require("aws-cdk-lib/aws-ses");

// Verifies dentomic.co.uk in Amazon SES (London) so Cognito can email sign-in codes from no-reply@dentomic.co.uk.
// After deploying, add the three DKIM CNAME records from the outputs to Squarespace DNS.
class EmailStack extends cdk.Stack {
  constructor(scope, id, props) {
    super(scope, id, props);
    const identity = new ses.EmailIdentity(this, "Domain", {
      identity: ses.Identity.domain(props.domainName),
    });
    identity.dkimRecords.forEach((r, i) => {
      new cdk.CfnOutput(this, `DkimRecord${i + 1}`, {
        description: `Squarespace custom record ${i + 1}: type CNAME`,
        value: cdk.Fn.join("", ["Name: ", r.name, "  |  Data: ", r.value]),
      });
    });
  }
}
module.exports = { EmailStack };
