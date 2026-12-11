# Rolling back to the 2 Dec production build

Before the 11 Dec pilot deploy, each production function's live code was published as **version 1**
(description "Live 2 Dec build, kept for rollback"). The same bundles are in `backend/bundles/`, the
live CloudFormation template is `backend/DentomicApp.template.json`, and the live web app is `frontend/`.

Backend (per function, production profile):

    url=$(aws lambda get-function --function-name <name> --qualifier 1 --query Code.Location --output text)
    curl -s -o old.zip "$url" && aws lambda update-function-code --function-name <name> --zip-file fileb://old.zip

Model and environment settings for version 1 are shown by
`aws lambda get-function-configuration --function-name <name> --qualifier 1`.

Frontend: zip `frontend/` (with its own `js/aws-config.js`) and deploy it to Amplify app `duqmtbktdiyx7`,
branch `main`, with `scripts/deploy-frontend.sh`.
