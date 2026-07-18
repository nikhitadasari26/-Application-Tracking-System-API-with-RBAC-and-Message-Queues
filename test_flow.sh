#!/bin/bash

# Ensure script stops on first error
set -e

echo "========================================="
echo " ATS API - Video Walkthrough Test Script"
echo "========================================="

echo -e "\n0. Initialize Database Schema..."
docker compose exec api npx prisma db push

echo -e "\n1. Clean and Seed Database..."
docker compose exec db psql -U ats_user -d ats_db -c "TRUNCATE \"Company\", \"User\", \"Job\", \"Application\", \"ApplicationHistory\" CASCADE;"
docker compose exec db psql -U ats_user -d ats_db -c "INSERT INTO \"Company\" (id, name, created_at) VALUES ('11111111-1111-4111-a111-111111111111', 'Acme Corp', NOW()) ON CONFLICT DO NOTHING;"

echo -e "\n2. Register a Recruiter..."
curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"recruiter@acme.com", "password":"password123", "role":"recruiter", "company_id":"11111111-1111-4111-a111-111111111111"}' | jq .

echo -e "\n\n3. Login as Recruiter & Save Token..."
RECRUITER_TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"recruiter@acme.com", "password":"password123"}' | jq -r .token)

echo "Recruiter Token: $RECRUITER_TOKEN"

echo -e "\n4. Create a Job (Recruiter)..."
JOB_ID=$(curl -s -X POST http://localhost:3000/api/jobs \
  -H "Authorization: Bearer $RECRUITER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Software Engineer", "description":"Looking for a great backend engineer!"}' | jq -r .id)

echo "Created Job ID: $JOB_ID"

echo -e "\n5. Register a Candidate..."
curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"candidate@example.com", "password":"password123", "role":"candidate"}' | jq .

echo -e "\n\n6. Login as Candidate & Save Token..."
CANDIDATE_TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"candidate@example.com", "password":"password123"}' | jq -r .token)

echo "Candidate Token: $CANDIDATE_TOKEN"

echo -e "\n7. Candidate Applies for the Job..."
APP_ID=$(curl -s -X POST http://localhost:3000/api/jobs/$JOB_ID/applications \
  -H "Authorization: Bearer $CANDIDATE_TOKEN" \
  -H "Content-Type: application/json" | jq -r .id)

echo "Created Application ID: $APP_ID"

echo -e "\n8. Wait a moment for background worker to process application emails..."
sleep 2

echo -e "\n9. Recruiter Updates Application Stage to 'Screening'..."
curl -s -X PUT http://localhost:3000/api/applications/$APP_ID/stage \
  -H "Authorization: Bearer $RECRUITER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"stage":"Screening"}' | jq .

echo -e "\n\n10. Wait a moment for background worker to process stage update emails..."
sleep 2

echo -e "\n11. Invalid Transition Check: Recruiter tries jumping 'Screening' straight to 'Hired'..."
curl -s -X PUT http://localhost:3000/api/applications/$APP_ID/stage \
  -H "Authorization: Bearer $RECRUITER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"stage":"Hired"}' | jq .

echo -e "\n12. Verify Mock Emails (Background Worker Output)..."
echo "------------------- mock_emails.log -------------------"
docker compose exec worker cat mock_emails.log
echo "-------------------------------------------------------"

echo -e "\nTest Flow Complete!"
