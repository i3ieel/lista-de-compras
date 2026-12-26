#!/usr/bin/env bash
# Configuracao unica, executada pelo Gabriel no Cloud Shell (conta dona do projeto).
# Cria: papel personalizado minimo + conta de servico SEM chave + federacao
# de identidade confiando apenas em workflows do GitHub do dono i3ieel.
# Nao cria chave JSON, nao mexe em Auth/Firestore/regras/cobranca.
set -euo pipefail

PROJECT="calendario-de-escala-v1"
ROLE_ID="bielRegistrarApps"
SA_NAME="biel-firebase-apps"
SA_EMAIL="${SA_NAME}@${PROJECT}.iam.gserviceaccount.com"
POOL_ID="github-biel"
PROVIDER_ID="github"

gcloud config set project "$PROJECT"
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
echo "Projeto: $PROJECT  Numero: $PROJECT_NUMBER"

# API de gerenciamento do Firebase (gratuita; projeto ja e Firebase/Spark)
gcloud services enable firebase.googleapis.com apikeys.googleapis.com iamcredentials.googleapis.com sts.googleapis.com --project="$PROJECT"

PERMISSIONS="firebase.clients.create,firebase.clients.get,firebase.clients.list,firebase.projects.get,resourcemanager.projects.get,clientauthconfig.clients.create,clientauthconfig.clients.get,apikeys.keys.get,apikeys.keys.list,apikeys.keys.lookup,serviceusage.services.get,serviceusage.services.list,serviceusage.operations.get"

if gcloud iam roles describe "$ROLE_ID" --project="$PROJECT" >/dev/null 2>&1; then
  gcloud iam roles update "$ROLE_ID" --project="$PROJECT" \
    --title="Biel registrar apps" \
    --description="Somente registrar app Android, cadastrar SHA-1 e baixar configuracao. Sem Auth, Firestore, regras, IAM ou cobranca." \
    --permissions="$PERMISSIONS" --stage=GA
else
  gcloud iam roles create "$ROLE_ID" --project="$PROJECT" \
    --title="Biel registrar apps" \
    --description="Somente registrar app Android, cadastrar SHA-1 e baixar configuracao. Sem Auth, Firestore, regras, IAM ou cobranca." \
    --permissions="$PERMISSIONS" --stage=GA
fi

if ! gcloud iam service-accounts describe "$SA_EMAIL" --project="$PROJECT" >/dev/null 2>&1; then
  gcloud iam service-accounts create "$SA_NAME" --project="$PROJECT" \
    --display-name="Biel registrar apps Firebase (sem chave)"
fi

gcloud projects add-iam-policy-binding "$PROJECT" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="projects/${PROJECT}/roles/${ROLE_ID}" --condition=None >/dev/null

if ! gcloud iam workload-identity-pools describe "$POOL_ID" \
      --project="$PROJECT" --location=global >/dev/null 2>&1; then
  gcloud iam workload-identity-pools create "$POOL_ID" \
    --project="$PROJECT" --location=global \
    --display-name="GitHub do Biel"
fi

if ! gcloud iam workload-identity-pools providers describe "$PROVIDER_ID" \
      --project="$PROJECT" --location=global \
      --workload-identity-pool="$POOL_ID" >/dev/null 2>&1; then
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER_ID" \
    --project="$PROJECT" --location=global \
    --workload-identity-pool="$POOL_ID" \
    --display-name="GitHub Actions" \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository_owner=assertion.repository_owner,attribute.repository=assertion.repository" \
    --attribute-condition="assertion.repository_owner=='i3ieel'"
fi

# Somente workflows de repositorios do dono i3ieel podem usar a conta limitada.
gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
  --project="$PROJECT" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/attribute.repository_owner/i3ieel" >/dev/null

echo ""
echo "PRONTO. Envie esta tela para o Biel (nao e segredo):"
echo "PROJECT_NUMBER=${PROJECT_NUMBER}"
echo "SERVICE_ACCOUNT=${SA_EMAIL}"
echo "WORKLOAD_IDENTITY_PROVIDER=projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/providers/${PROVIDER_ID}"
