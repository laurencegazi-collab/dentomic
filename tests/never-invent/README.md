# Never-invent check (live model, fictional cases)

Builds the app's real note and letter prompts from a frontend build, sends them to London Claude Sonnet 4.6
with the server's system boundary (`backend/lambda/shared/boundary.mjs`), and checks each field for details
the fictional transcript never contained (`cases.json` → `forbid`).

    cd <build dir> && python3 -m http.server 8099 --bind 127.0.0.1 &
    npm i jsdom@24 @aws-sdk/client-bedrock-runtime @aws-sdk/credential-providers
    node build-prompts.mjs http://127.0.0.1:8099/index.html cases.json prompts.json
    AWS_PROFILE=staging node run-model.mjs prompts.json 3 report.json

Uses staging credentials and fictional data only. A forbidden-word hit is a prompt to read the field, not
an automatic failure: field names and plain-words definitions can match.
