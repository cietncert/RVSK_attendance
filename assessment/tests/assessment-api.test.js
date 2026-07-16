const http = require('http');
const https = require('https');
const { URL } = require('url');
const config = require('../../config');

// Configuration from config file
const BASE_URL = config.test.baseUrl;
const STATE_ID = config.test.stateId;
const AUTH_BASE_URL = config.test.authBaseUrl;
const AUTH_USERNAME = config.test.authUsername;
const AUTH_PASSWORD = config.test.authPassword;
const PRESET_ACCESS_TOKEN = config.test.accessToken;

// Test data - using dummy data that should exist in DB
const TEST_SCHOOL_UDISE_CODE = '24261105101'; // From dummy school data
const TEST_SUBJECT_CODE = 'MATH'; // From dummy subject data
const TEST_SUBJECT_CODE_2 = 'ENG'; // From dummy subject data

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

// Helper function to make HTTP requests
function makeRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const isHttps = urlObj.protocol === 'https:';
    const client = isHttps ? https : http;

    const requestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port || (isHttps ? 443 : 80),
      path: urlObj.pathname + urlObj.search,
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    };

    const req = client.request(requestOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        let parsedData;
        try {
          parsedData = JSON.parse(data);
        } catch (e) {
          parsedData = data;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: parsedData,
        });
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    if (options.body !== undefined) {
      // Write string bodies (e.g. form-encoded) as-is; JSON-encode objects.
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }

    req.end();
  });
}

// Test runner
let passedTests = 0;
let failedTests = 0;
const testResults = [];

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function test(name, testFn) {
  return async () => {
    try {
      log(`\n🧪 Running: ${name}`, 'cyan');
      await testFn();
      passedTests += 1;
      log(`✅ PASSED: ${name}`, 'green');
      testResults.push({ name, status: 'PASSED' });
    } catch (error) {
      failedTests += 1;
      log(`❌ FAILED: ${name}`, 'red');
      log(`   Error: ${error.message}`, 'red');
      if (error.response) {
        log(`   Status: ${error.response.statusCode}`, 'red');
        log(`   Response: ${JSON.stringify(error.response.body, null, 2)}`, 'red');
      }
      testResults.push({ name, status: 'FAILED', error: error.message });
    }
  };
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}

function assertStatus(response, expectedStatus) {
  if (response.statusCode !== expectedStatus) {
    throw new Error(
      `Expected status ${expectedStatus}, but got ${response.statusCode}. Response: ${JSON.stringify(response.body)}`,
    );
  }
}

// Global variables to store tokens and assessment IDs
let oauthToken = null;
let assessmentId = null;

// Test Suite
async function runTests() {
  log(`\n${'='.repeat(80)}`, 'blue');
  log('ASSESSMENT API TEST SUITE', 'blue');
  log('='.repeat(80), 'blue');
  log(`Base URL: ${BASE_URL}`, 'yellow');
  log(`State ID: ${STATE_ID}`, 'yellow');
  log(`${'='.repeat(80)}\n`, 'blue');

  // Test 1: Get access token from the central auth service
  await test('Get Access Token (central auth)', async () => {
    if (PRESET_ACCESS_TOKEN) {
      oauthToken = PRESET_ACCESS_TOKEN;
      log('   Using pre-issued token from TEST_ACCESS_TOKEN', 'green');
      return;
    }
    assert(AUTH_BASE_URL, 'Set TEST_AUTH_BASE_URL (or AUTH_API_BASE_URL), or provide TEST_ACCESS_TOKEN');
    // Central auth /login expects application/x-www-form-urlencoded (not JSON),
    // and returns the token under data.access_token.
    const response = await makeRequest(`${AUTH_BASE_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        username: AUTH_USERNAME,
        password: AUTH_PASSWORD,
      }).toString(),
    });

    assertStatus(response, 200);
    const token = response.body?.data?.access_token || response.body?.access_token;
    assert(token, 'access_token should be present');
    oauthToken = token;
    log(`   Token received: ${oauthToken.substring(0, 20)}...`, 'green');
  })();

  // Test 2: Register Assessment - Success Case
  await test('Register Assessment - Valid Request', async () => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const startDate = today.toISOString().split('T')[0];
    const endDate = tomorrow.toISOString().split('T')[0];

    // Get current academic year
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;
    let academicYearStart = currentYear;
    if (currentMonth < 4) {
      academicYearStart = currentYear - 1;
    }
    const academicYear = `${academicYearStart}-${String(academicYearStart + 1).slice(-2)}`;

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/register`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${oauthToken}`,
        },
        body: {
          assessment_type: 'SAT',
          assessment_name: 'Summative Baseline Sem 2',
          academic_year: academicYear,
          start_date: startDate,
          end_date: endDate,
          percentage_benchmark: {
            lo_level: [75.5],
            subject_level: [60, 45, 33],
          },
        },
      },
    );

    assertStatus(response, 200);
    assert(response.body.status === 'Registered', 'Status should be Registered');
    assert(response.body.assessment_id, 'Assessment ID should be present');
    assert(response.body.message, 'Message should be present');
    assessmentId = response.body.assessment_id;
    log(`   Assessment ID: ${assessmentId.substring(0, 30)}...`, 'green');
  })();

  // Test 3: Register Assessment - Invalid Assessment Type
  await test('Register Assessment - Invalid Assessment Type', async () => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const startDate = today.toISOString().split('T')[0];
    const endDate = tomorrow.toISOString().split('T')[0];

    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;
    let academicYearStart = currentYear;
    if (currentMonth < 4) {
      academicYearStart = currentYear - 1;
    }
    const academicYear = `${academicYearStart}-${String(academicYearStart + 1).slice(-2)}`;

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/register`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${oauthToken}`,
        },
        body: {
          assessment_type: 'INVALID_TYPE',
          assessment_name: 'Test Assessment',
          academic_year: academicYear,
          start_date: startDate,
          end_date: endDate,
          percentage_benchmark: {
            lo_level: [75.5],
            subject_level: [60, 45, 33],
          },
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
  })();

  // Test 4: Register Assessment - Invalid Academic Year Format
  await test('Register Assessment - Invalid Academic Year Format', async () => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const startDate = today.toISOString().split('T')[0];
    const endDate = tomorrow.toISOString().split('T')[0];

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/register`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${oauthToken}`,
        },
        body: {
          assessment_type: 'SAT',
          assessment_name: 'Test Assessment',
          academic_year: '2024',
          start_date: startDate,
          end_date: endDate,
          percentage_benchmark: {
            lo_level: [75.5],
            subject_level: [60, 45, 33],
          },
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
  })();

  // Test 5: Register Assessment - Missing Required Field
  await test('Register Assessment - Missing Required Field', async () => {
    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/register`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${oauthToken}`,
        },
        body: {
          assessment_type: 'SAT',
          assessment_name: 'Test Assessment',
          // Missing academic_year
          start_date: '2024-10-10',
          end_date: '2024-10-11',
          percentage_benchmark: {
            lo_level: [75.5],
            subject_level: [60, 45, 33],
          },
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
    assert(
      response.body.message.includes('academic_year'),
      'Error message should mention academic_year',
    );
  })();

  // Test 6: Upload Subject Level Data - Success Case
  await test('Upload Subject Level Data - Valid Request', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/upload/subject_level`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
        body: {
          data: [
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              count_students_assessed: 45,
              avg_percent: 72.5,
              student_achieving_benchmark_count: [20, 15, 10], // Matches subject_level [60, 45, 33]
              count_students_absent: 5,
            },
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'F',
              subject_code: TEST_SUBJECT_CODE,
              count_students_assessed: 42,
              avg_percent: 75.3,
              student_achieving_benchmark_count: [22, 12, 8],
              count_students_absent: 6,
            },
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE_2,
              count_students_assessed: 45,
              avg_percent: 68.2,
              student_achieving_benchmark_count: [18, 17, 10],
              count_students_absent: 5,
            },
          ],
        },
      },
    );

    assertStatus(response, 200);
    assert(response.body.status === 'Success', 'Status should be Success');
    assert(response.body.records_processed === 3, 'Should process 3 records');
    log(`   Records processed: ${response.body.records_processed}`, 'green');
  })();

  // Test 7: Upload Subject Level Data - Invalid School UDISE Code
  await test('Upload Subject Level Data - Invalid School UDISE Code', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/upload/subject_level`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
        body: {
          data: [
            {
              school_udise_code: '99999999999', // Invalid UDISE code
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              count_students_assessed: 45,
              avg_percent: 72.5,
              student_achieving_benchmark_count: [20, 15, 10],
              count_students_absent: 5,
            },
          ],
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
    assert(
      response.body.message.includes('School UDISE code does not exist'),
      'Error message should mention school UDISE code',
    );
  })();

  // Test 8: Upload Subject Level Data - Invalid Subject Code
  await test('Upload Subject Level Data - Invalid Subject Code', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/upload/subject_level`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
        body: {
          data: [
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: 'INVALID_SUBJECT',
              count_students_assessed: 45,
              avg_percent: 72.5,
              student_achieving_benchmark_count: [20, 15, 10],
              count_students_absent: 5,
            },
          ],
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
    assert(
      response.body.message.includes('Subject code does not exist'),
      'Error message should mention subject code',
    );
  })();

  // Test 9: Upload Subject Level Data - Benchmark Count Mismatch
  await test('Upload Subject Level Data - Benchmark Count Mismatch', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/upload/subject_level`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
        body: {
          data: [
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              count_students_assessed: 45,
              avg_percent: 72.5,
              student_achieving_benchmark_count: [20, 15], // Wrong length (should be 3)
              count_students_absent: 5,
            },
          ],
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
    assert(
      response.body.message.includes('student_achieving_benchmark_count array length'),
      'Error message should mention benchmark count length',
    );
  })();

  // Test 10: Upload Subject Level Data - Duplicate in Request
  await test('Upload Subject Level Data - Duplicate in Request', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/upload/subject_level`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
        body: {
          data: [
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              count_students_assessed: 45,
              avg_percent: 72.5,
              student_achieving_benchmark_count: [20, 15, 10],
              count_students_absent: 5,
            },
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE, // Duplicate
              count_students_assessed: 50,
              avg_percent: 75.0,
              student_achieving_benchmark_count: [25, 20, 15],
              count_students_absent: 3,
            },
          ],
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
    assert(
      response.body.message.includes('duplicates'),
      'Error message should mention duplicates',
    );
  })();

  // Test 11: Upload LO Level Data - Success Case
  await test('Upload LO Level Data - Valid Request', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/upload/lo_level`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
        body: {
          data: [
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              lo_id: 'LO_001',
              lo_description: 'Understanding Basic Concepts',
              avg_percent: 78.5,
              student_achieving_benchmark_count: [35], // Matches lo_level [75.5]
            },
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'F',
              subject_code: TEST_SUBJECT_CODE,
              lo_id: 'LO_001',
              lo_description: 'Understanding Basic Concepts',
              avg_percent: 80.2,
              student_achieving_benchmark_count: [38],
            },
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              lo_id: 'LO_002',
              lo_description: 'Problem Solving',
              avg_percent: 72.3,
              student_achieving_benchmark_count: [32],
            },
          ],
        },
      },
    );

    assertStatus(response, 200);
    assert(response.body.status === 'Success', 'Status should be Success');
    assert(response.body.records_processed === 3, 'Should process 3 records');
    log(`   Records processed: ${response.body.records_processed}`, 'green');
  })();

  // Test 12: Upload LO Level Data - Invalid School UDISE Code
  await test('Upload LO Level Data - Invalid School UDISE Code', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/upload/lo_level`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
        body: {
          data: [
            {
              school_udise_code: '99999999999',
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              lo_description: 'Understanding Basic Concepts',
              avg_percent: 78.5,
              student_achieving_benchmark_count: [35],
            },
          ],
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
  })();

  // Test 13: Upload LO Level Data - Benchmark Count Mismatch
  await test('Upload LO Level Data - Benchmark Count Mismatch', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/upload/lo_level`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
        body: {
          data: [
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              lo_description: 'Understanding Basic Concepts',
              avg_percent: 78.5,
              student_achieving_benchmark_count: [35, 40], // Wrong length (should be 1)
            },
          ],
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
    assert(
      response.body.message.includes('student_achieving_benchmark_count array length'),
      'Error message should mention benchmark count length',
    );
  })();

  // Test 14: Upload LO Level Data - Duplicate in Request
  await test('Upload LO Level Data - Duplicate in Request', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/upload/lo_level`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
        body: {
          data: [
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              lo_description: 'Understanding Basic Concepts',
              avg_percent: 78.5,
              student_achieving_benchmark_count: [35],
            },
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              lo_description: 'Understanding Basic Concepts', // Duplicate
              avg_percent: 80.0,
              student_achieving_benchmark_count: [38],
            },
          ],
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
    assert(
      response.body.message.includes('duplicates'),
      'Error message should mention duplicates',
    );
  })();

  // Test 15: Close Assessment Session - Success Case
  await test('Close Assessment Session - Valid Request', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/status?assessment_id=${encodeURIComponent(assessmentId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
      },
    );

    assertStatus(response, 200);
    assert(response.body.status === 'Completed', 'Status should be Completed');
    assert(response.body.message, 'Message should be present');
    log('   Assessment closed successfully', 'green');
  })();

  // Test 16: Close Assessment Session - Already Closed
  await test('Close Assessment Session - Already Closed', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/status?assessment_id=${encodeURIComponent(assessmentId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
    assert(
      response.body.message.includes('already completed'),
      'Error message should mention already completed',
    );
  })();

  // Test 17: Close Assessment Session - Assessment ID Mismatch
  await test('Close Assessment Session - Assessment ID Mismatch', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/status?assessment_id=INVALID_ID`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
      },
    );

    assertStatus(response, 400);
    assert(response.body.error === 'BAD_REQUEST', 'Should return BAD_REQUEST error');
    assert(
      response.body.message.includes('does not match'),
      'Error message should mention ID mismatch',
    );
  })();

  // Test 18: Upload Subject Level Data - After Assessment Closed (Should Fail)
  await test('Upload Subject Level Data - After Assessment Closed', async () => {
    if (!assessmentId) {
      throw new Error('Assessment ID not available. Run register test first.');
    }

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/upload/subject_level`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${assessmentId}`,
        },
        body: {
          data: [
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              count_students_assessed: 45,
              avg_percent: 72.5,
              student_achieving_benchmark_count: [20, 15, 10],
              count_students_absent: 5,
            },
          ],
        },
      },
    );

    assertStatus(response, 403);
    assert(response.body.error === 'FORBIDDEN', 'Should return FORBIDDEN error');
    assert(
      response.body.message.includes('Invalid or inactive assessment ID'),
      'Error message should mention inactive assessment',
    );
  })();

  // Test 19: Upload Subject Level Data - Missing Authorization Header
  await test('Upload Subject Level Data - Missing Authorization Header', async () => {
    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/upload/subject_level`,
      {
        method: 'POST',
        body: {
          data: [
            {
              school_udise_code: TEST_SCHOOL_UDISE_CODE,
              grade: 8,
              gender: 'M',
              subject_code: TEST_SUBJECT_CODE,
              count_students_assessed: 45,
              avg_percent: 72.5,
              student_achieving_benchmark_count: [20, 15, 10],
              count_students_absent: 5,
            },
          ],
        },
      },
    );

    assertStatus(response, 401);
    assert(response.body.error === 'UNAUTHORIZED', 'Should return UNAUTHORIZED error');
  })();

  // Test 20: Register Assessment - Without OAuth Token
  await test('Register Assessment - Without OAuth Token', async () => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const startDate = today.toISOString().split('T')[0];
    const endDate = tomorrow.toISOString().split('T')[0];

    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;
    let academicYearStart = currentYear;
    if (currentMonth < 4) {
      academicYearStart = currentYear - 1;
    }
    const academicYear = `${academicYearStart}-${String(academicYearStart + 1).slice(-2)}`;

    const response = await makeRequest(
      `${BASE_URL}/api/v1/states/${STATE_ID}/assessments/register`,
      {
        method: 'POST',
        body: {
          assessment_type: 'SAT',
          assessment_name: 'Test Assessment',
          academic_year: academicYear,
          start_date: startDate,
          end_date: endDate,
          percentage_benchmark: {
            lo_level: [75.5],
            subject_level: [60, 45, 33],
          },
        },
      },
    );

    // OAuth middleware uses res.sendStatus(401) which doesn't return a JSON body
    assertStatus(response, 401);
    // Note: sendStatus doesn't return a body, so we only check the status code
  })();

  // Print Summary
  log(`\n${'='.repeat(80)}`, 'blue');
  log('TEST SUMMARY', 'blue');
  log('='.repeat(80), 'blue');
  log(`Total Tests: ${passedTests + failedTests}`, 'yellow');
  log(`Passed: ${passedTests}`, 'green');
  log(`Failed: ${failedTests}`, failedTests > 0 ? 'red' : 'green');
  log('='.repeat(80), 'blue');

  if (failedTests > 0) {
    log('\nFailed Tests:', 'red');
    testResults
      .filter((result) => result.status === 'FAILED')
      .forEach((result) => {
        log(`  - ${result.name}: ${result.error}`, 'red');
      });
  }

  log('\n', 'reset');
  process.exit(failedTests > 0 ? 1 : 0);
}

// Run tests
runTests().catch((error) => {
  log(`\n❌ Fatal Error: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
