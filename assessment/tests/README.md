# Assessment API Test Suite

This test suite covers all assessment-related APIs including registration, subject-level upload, LO-level upload, and status management.

## Prerequisites

1. Ensure the API server is running
2. Ensure the database has the required dummy data:
   - `assessment_master` table should have at least one active assessment type (e.g., 'SAT')
   - `subject_master` table should have at least 'MATH' and 'ENG' subject codes
   - `school` table should have at least one school with UDISE code '24261105101'

## Configuration

Tokens now come from the central Generic Authentication API, not this service.
Provide either service-account credentials or a pre-issued token:

    # Option A: service account (script calls POST {AUTH}/login)
    TEST_AUTH_BASE_URL=https://api-nvsk.diksha.gov.in/auth \
    TEST_AUTH_USERNAME=<service-user> \
    TEST_AUTH_PASSWORD=<password> \
    node assessment/tests/assessment-api.test.js

    # Option B: pre-issued token
    TEST_ACCESS_TOKEN=<jwt> node assessment/tests/assessment-api.test.js

The token's `state_id` claim must match `TEST_STATE_ID` (default `24`).

### For Localhost:
```bash
node assessment/tests/assessment-api.test.js
```

### For Deployed URL:
```bash
TEST_BASE_URL=https://your-deployed-url.com node assessment/tests/assessment-api.test.js
```

### For Different State ID:
```bash
TEST_STATE_ID=25 node assessment/tests/assessment-api.test.js
```

## Test Coverage

The test suite includes the following test cases:

### 1. Access Token Acquisition
- ✅ Get Access Token - Obtains a token from the central auth service (`POST {AUTH}/login`), or uses a pre-issued `TEST_ACCESS_TOKEN`

### 2. Assessment Registration (`/v1/states/:stateId/assessments/register`)
- ✅ Valid Request - Successfully registers an assessment
- ✅ Invalid Assessment Type - Rejects invalid assessment types
- ✅ Invalid Academic Year Format - Validates academic year format (YYYY-YY)
- ✅ Missing Required Field - Validates required fields
- ✅ Without OAuth Token - Validates authentication

### 3. Subject Level Upload (`/v1/states/:stateId/assessments/upload/subject_level`)
- ✅ Valid Request - Successfully uploads subject-level data
- ✅ Invalid School UDISE Code - Validates school existence
- ✅ Invalid Subject Code - Validates subject existence
- ✅ Benchmark Count Mismatch - Validates benchmark array length
- ✅ Duplicate in Request - Validates no duplicates in single request
- ✅ Missing Authorization Header - Validates authentication
- ✅ After Assessment Closed - Validates assessment is in progress

### 4. LO Level Upload (`/v1/states/:stateId/assessments/upload/lo_level`)
- ✅ Valid Request - Successfully uploads LO-level data
- ✅ Invalid School UDISE Code - Validates school existence
- ✅ Benchmark Count Mismatch - Validates benchmark array length
- ✅ Duplicate in Request - Validates no duplicates in single request

### 5. Assessment Status (`/v1/states/:stateId/assessments/status`)
- ✅ Valid Request - Successfully closes an assessment session
- ✅ Already Closed - Prevents closing already closed assessments
- ✅ Assessment ID Mismatch - Validates query and header ID match

## Test Data

The tests use the following dummy data (should exist in your database):

- **School UDISE Code**: `24261105101`
- **Subject Codes**: `MATH`, `ENG`
- **Assessment Type**: `SAT`
- **State ID**: `24` (must match the access token's `state_id` claim)

## Running Tests

### Basic Usage:
```bash
node assessment/tests/assessment-api.test.js
```

### With Environment Variables:
```bash
TEST_BASE_URL=http://localhost:3000 TEST_STATE_ID=24 node assessment/tests/assessment-api.test.js
```

### For Production/Staging:
```bash
TEST_BASE_URL=https://api.example.com node assessment/tests/assessment-api.test.js
```

## Expected Output

The test suite provides colored output:
- 🟢 Green: Passed tests
- 🔴 Red: Failed tests
- 🔵 Blue: Test suite information
- 🟡 Yellow: Configuration information
- 🔷 Cyan: Test execution information

At the end, a summary is displayed showing:
- Total tests run
- Number of passed tests
- Number of failed tests
- Details of any failed tests

## Notes

1. **Test Order**: Tests are designed to run sequentially. Some tests depend on previous tests (e.g., upload tests require a registered assessment).

2. **Assessment ID**: The test suite automatically captures the `assessment_id` from the registration response and uses it in subsequent tests.

3. **State ID**: The access token's `state_id` claim must match `TEST_STATE_ID` (default 24). A mismatch yields `403 access_denied`.

4. **Database State**: The tests may modify database state. Consider running tests against a test database or cleaning up after tests.

5. **Date Handling**: The registration test uses current date and calculates the academic year automatically based on the current month (academic year starts in April).

## Troubleshooting

### Access Token Error
- Verify the central-auth service-account credentials (`TEST_AUTH_USERNAME`/`TEST_AUTH_PASSWORD`) are correct
- Ensure the token's `state_id` claim matches `TEST_STATE_ID`
- Check that the central auth service (`TEST_AUTH_BASE_URL`) is reachable

### Assessment Registration Fails
- Verify `assessment_master` table has the required assessment type
- Check if there's already an active session for the assessment type
- Verify date ranges are valid for the academic year

### Upload Tests Fail
- Verify school and subject master data exists
- Check if the assessment session is still in progress
- Verify benchmark array lengths match the registered assessment

### Connection Errors
- Ensure the API server is running
- Verify the BASE_URL is correct
- Check network connectivity

