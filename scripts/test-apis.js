#!/usr/bin/env node
'use strict';

/**
 * Sequential API test script for nvsk_api
 *
 * Run all sections:
 *   node scripts/test-apis.js
 *
 * Run a specific section:
 *   node scripts/test-apis.js auth
 *   node scripts/test-apis.js school-v1
 *   node scripts/test-apis.js school-v2
 *   node scripts/test-apis.js assessment
 *
 * Skip assessment register and use an existing session ID:
 *   ASSESSMENT_ID=<id> node scripts/test-apis.js assessment
 *
 * Custom base URL:
 *   TEST_BASE_URL=http://localhost:3000 node scripts/test-apis.js
 *
 * Token acquisition (choose one):
 *   TEST_AUTH_USERNAME=svc_user TEST_AUTH_PASSWORD=*** TEST_AUTH_BASE_URL=https://api-nvsk.diksha.gov.in/auth node scripts/test-apis.js
 *   TEST_ACCESS_TOKEN=<jwt> node scripts/test-apis.js
 */

const BASE_URL       = process.env.TEST_BASE_URL  || '';
const STATE_ID       = '99';
const TEST_SCHOOLS   = ['99020102604', '99020102607'];
const ATTENDANCE_DATE = '2026-05-06';

const AUTH_BASE_URL = process.env.TEST_AUTH_BASE_URL || process.env.AUTH_API_BASE_URL || '';
const ACCESS_TOKEN  = process.env.TEST_ACCESS_TOKEN  || '';
const AUTH_USERNAME = process.env.TEST_AUTH_USERNAME || '';
const AUTH_PASSWORD = process.env.TEST_AUTH_PASSWORD || '';

const VALID_SECTIONS = ['auth', 'school-v1', 'school-v2', 'assessment'];

let passed  = 0;
let failed  = 0;
let skipped = 0;

// ─── Utilities ───────────────────────────────────────────────────────────────

function section(title) {
  console.log(`\n${'─'.repeat(52)}`);
  console.log(`  ${title}`);
  console.log('─'.repeat(52));
}

function logResult(label, status, detail = '') {
  const icons = { PASS: '✓', FAIL: '✗', SKIP: '○' };
  const icon  = icons[status] || '?';
  const text  = detail.length > 120 ? detail.substring(0, 120) + '…' : detail;
  console.log(`  ${icon} [${status}] ${label}${text ? '  →  ' + text : ''}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const options = { method, headers };
  if (body !== undefined) options.body = JSON.stringify(body);

  const res  = await fetch(`${BASE_URL}${path}`, options);
  const text = await res.text();
  let json   = null;
  try { json = JSON.parse(text); } catch { json = text || null; }

  return { status: res.status, body: json };
}

async function runTest(label, fn) {
  try {
    const detail = await fn();
    logResult(label, 'PASS', detail != null ? JSON.stringify(detail) : '');
    passed++;
    return { ok: true, value: detail };
  } catch (err) {
    logResult(label, 'FAIL', err.message);
    failed++;
    return { ok: false };
  }
}

// Fetches a fresh token from the central auth service — every section that needs
// auth calls this first. NOTE: /login expects application/x-www-form-urlencoded
// (OAuth2 password form), NOT JSON, and returns the token under `data.access_token`.
async function getToken() {
  if (ACCESS_TOKEN) return ACCESS_TOKEN;
  assert(AUTH_BASE_URL, 'Set TEST_AUTH_BASE_URL / AUTH_API_BASE_URL, or provide TEST_ACCESS_TOKEN');
  const res = await fetch(`${AUTH_BASE_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: AUTH_USERNAME, password: AUTH_PASSWORD }),
  });
  let body = null;
  try { body = await res.json(); } catch (e) { /* non-JSON body */ }
  assert(res.status === 200, `HTTP ${res.status}: ${JSON.stringify(body)}`);
  const token = body?.data?.access_token ?? body?.access_token;
  assert(token, 'Missing access_token in login response');
  return token;
}

// ─── Sections ────────────────────────────────────────────────────────────────

async function runAuth() {
  section('1. Central Auth');

  let token = null;
  await runTest('Get access token (POST /login on central auth)', async () => {
    token = await getToken();
    assert(token, 'No token acquired');
    return { token_preview: `${token.substring(0, 16)}…` };
  });

  await runTest('Protected route rejects request without token (401)', async () => {
    const res = await request('POST', `/api/v1/states/${STATE_ID}/schools/teacher-attendance/bulk`, []);
    assert(res.status === 401, `Expected 401, got ${res.status}`);
    return { status: res.status };
  });

  await runTest('Protected route rejects a garbage token (403)', async () => {
    const res = await request('POST', `/api/v1/states/${STATE_ID}/schools/teacher-attendance/bulk`, [], 'not-a-jwt');
    assert(res.status === 403, `Expected 403, got ${res.status}`);
    return { status: res.status };
  });

  return token;
}

async function runSchoolV1(token) {
  section('2. School — V1');

  await runTest('Teacher attendance bulk upload', async () => {
    const res = await request(
      'POST',
      `/api/v1/states/${STATE_ID}/schools/teacher-attendance/bulk`,
      [
        { udiseCode: '99020102604', attendanceDate: ATTENDANCE_DATE, totalTeachersMarked: 10, totalTeachersPresent: 8, totalTeachersAbsent: 2 },
        { udiseCode: '99020102607', attendanceDate: ATTENDANCE_DATE, totalTeachersMarked: 8,  totalTeachersPresent: 7, totalTeachersAbsent: 1 },
      ],
      token,
    );
    assert(res.status === 200, `HTTP ${res.status}: ${JSON.stringify(res.body)}`);
    return { status: res.status };
  });

  await runTest('Student attendance bulk upload', async () => {
    const res = await request(
      'POST',
      `/api/v1/states/${STATE_ID}/schools/student-attendance/bulk`,
      [
        { udiseCode: '99020102604', attendanceDate: ATTENDANCE_DATE, totalStudentsPresent: 120, totalStudentsAbsent: 30 },
        { udiseCode: '99020102607', attendanceDate: ATTENDANCE_DATE, totalStudentsPresent: 100, totalStudentsAbsent: 20 },
      ],
      token,
    );
    assert(res.status === 200, `HTTP ${res.status}: ${JSON.stringify(res.body)}`);
    return { status: res.status };
  });

  await runTest('School info update (enrollment totals)', async () => {
    const res = await request(
      'PATCH',
      `/api/v1/states/${STATE_ID}/schools/info-update`,
      [
        { udiseCode: '99020102604', totalStudents: 150, totalTeachers: 10 },
        { udiseCode: '99020102607', totalStudents: 120, totalTeachers: 8  },
      ],
      token,
    );
    assert(res.status === 200, `HTTP ${res.status}: ${JSON.stringify(res.body)}`);
    return { status: res.status };
  });
}

async function runSchoolV2(token) {
  section('3. School — V2');

  await runTest('Teacher attendance bulk upload (with onDuty)', async () => {
    const res = await request(
      'POST',
      `/api/v2/states/${STATE_ID}/schools/teacher-attendance/bulk`,
      [
        { udiseCode: '99020102604', attendanceDate: ATTENDANCE_DATE, totalTeachersMarked: 10, totalTeachersPresent: 7, totalTeachersAbsent: 2, totalTeachersOnDuty: 1 },
        { udiseCode: '99020102607', attendanceDate: ATTENDANCE_DATE, totalTeachersMarked: 8,  totalTeachersPresent: 6, totalTeachersAbsent: 1, totalTeachersOnDuty: 1 },
      ],
      token,
    );
    assert(res.status === 200, `HTTP ${res.status}: ${JSON.stringify(res.body)}`);
    return { status: res.status };
  });

  await runTest('Student attendance bulk upload (gender dimension)', async () => {
    const res = await request(
      'POST',
      `/api/v2/states/${STATE_ID}/schools/student-attendance/bulk`,
      [
        {
          udiseCode: '99020102604',
          attendanceDate: ATTENDANCE_DATE,
          grade: 5,
          totalPresent: { gender: { Male: 30, Female: 25, Transgender: 0 } },
          totalAbsent:  { gender: { Male: 5,  Female: 3,  Transgender: 0 } },
        },
        {
          udiseCode: '99020102607',
          attendanceDate: ATTENDANCE_DATE,
          grade: 5,
          totalPresent: { gender: { Male: 28, Female: 22, Transgender: 0 } },
          totalAbsent:  { gender: { Male: 4,  Female: 2,  Transgender: 0 } },
        },
      ],
      token,
    );
    assert(res.status === 200, `HTTP ${res.status}: ${JSON.stringify(res.body)}`);
    return { status: res.status };
  });

  await runTest('School info update (grade-wise enrollment)', async () => {
    const res = await request(
      'PATCH',
      `/api/v2/states/${STATE_ID}/schools/info-update`,
      [
        {
          udiseCode: '99020102604',
          totalTeachers: 10,
          gradeWiseEnrollment: [
            { grade: 1, gender: { Male: 20, Female: 18, Transgender: 0 } },
            { grade: 2, gender: { Male: 22, Female: 20, Transgender: 0 } },
            { grade: 5, gender: { Male: 30, Female: 25, Transgender: 0 } },
          ],
        },
        {
          udiseCode: '99020102607',
          totalTeachers: 8,
          gradeWiseEnrollment: [
            { grade: 1, gender: { Male: 18, Female: 15, Transgender: 0 } },
            { grade: 5, gender: { Male: 28, Female: 22, Transgender: 0 } },
          ],
        },
      ],
      token,
    );
    assert(res.status === 200, `HTTP ${res.status}: ${JSON.stringify(res.body)}`);
    return { status: res.status };
  });
}

async function runAssessment(token) {
  section('4. Assessment');

  // If ASSESSMENT_ID env var is set, skip register and use that ID directly.
  let assessmentId = process.env.ASSESSMENT_ID || null;

  if (assessmentId) {
    logResult('Register assessment session', 'SKIP', `using ASSESSMENT_ID=${assessmentId}`);
    skipped++;
  } else {
    // NOTE: Returns 409 if an active Summative session already exists for state 99.
    // Either close it first, or pass its ID via: ASSESSMENT_ID=<id> node scripts/test-apis.js assessment
    const result = await runTest('Register assessment session (Summative, 2025-26)', async () => {
      const res = await request(
        'POST',
        `/api/v1/states/${STATE_ID}/assessments/register`,
        {
          assessment_type:          'Summative',
          assessment_name:          'Test Summative 2025-26',
          academic_year:            '2025-26',
          start_date:               '2026-04-01',
          end_date:                 '2026-05-30',
          applicable_medium_codes:  ['ENG'],
          percentage_benchmark: {
            subject_level: [80, 60, 40],
            lo_level:      [80, 60],
          },
        },
        token,
      );
      assert(res.status === 200,       `HTTP ${res.status}: ${JSON.stringify(res.body)}`);
      assert(res.body?.assessment_id,  'Missing assessment_id in response');
      assessmentId = res.body.assessment_id;
      return { assessment_id: assessmentId, status: res.body.status };
    });

    if (!result.ok) {
      logResult('Upload subject-level data', 'SKIP', 'register failed');
      logResult('Upload LO-level data',      'SKIP', 'register failed');
      logResult('Close assessment session',  'SKIP', 'register failed');
      skipped += 3;
      return;
    }
  }

  // Subject-level upload
  // benchmark array length must match percentage_benchmark.subject_level (3 items registered above)
  // sum of benchmark array must be <= count_students_assessed
  await runTest('Upload subject-level data (MATH, grade 5, ENG)', async () => {
    const res = await request(
      'POST',
      `/api/v1/states/${STATE_ID}/assessments/${assessmentId}/upload/subject-level/bulk`,
      {
        data: [
          { udise_code: '99020102604', grade: 5, gender: 'M', subject_code: 'MATH', medium: 'ENG', count_students_assessed: 30, avg_percent: 72.5, count_students_achieving_benchmark: [8, 12, 5], count_students_absent: 5 },
          { udise_code: '99020102604', grade: 5, gender: 'F', subject_code: 'MATH', medium: 'ENG', count_students_assessed: 25, avg_percent: 75.0, count_students_achieving_benchmark: [7, 10, 4], count_students_absent: 3 },
          { udise_code: '99020102607', grade: 5, gender: 'M', subject_code: 'MATH', medium: 'ENG', count_students_assessed: 28, avg_percent: 68.0, count_students_achieving_benchmark: [7, 11, 4], count_students_absent: 4 },
          { udise_code: '99020102607', grade: 5, gender: 'F', subject_code: 'MATH', medium: 'ENG', count_students_assessed: 22, avg_percent: 71.0, count_students_achieving_benchmark: [6,  9, 3], count_students_absent: 2 },
        ],
      },
      token,
    );
    assert(res.status === 200, `HTTP ${res.status}: ${JSON.stringify(res.body)}`);
    return { records_processed: res.body.records_processed };
  });

  // LO-level upload — subject-level data for the same udise/grade/gender/subject/medium must exist first
  // benchmark array length must match percentage_benchmark.lo_level (2 items)
  await runTest('Upload LO-level data (MATH, grade 5, ENG, LO_MATH_5_01)', async () => {
    const res = await request(
      'POST',
      `/api/v1/states/${STATE_ID}/assessments/${assessmentId}/upload/lo-level/bulk`,
      {
        data: [
          { udise_code: '99020102604', grade: 5, gender: 'M', subject_code: 'MATH', medium: 'ENG', lo_id: 'LO_MATH_5_01', lo_description: 'Student can perform addition of two-digit numbers', avg_percent: 78.0, count_students_achieving_benchmark: [8, 12] },
          { udise_code: '99020102604', grade: 5, gender: 'F', subject_code: 'MATH', medium: 'ENG', lo_id: 'LO_MATH_5_01', lo_description: 'Student can perform addition of two-digit numbers', avg_percent: 80.0, count_students_achieving_benchmark: [7, 10] },
          { udise_code: '99020102607', grade: 5, gender: 'M', subject_code: 'MATH', medium: 'ENG', lo_id: 'LO_MATH_5_01', lo_description: 'Student can perform addition of two-digit numbers', avg_percent: 70.0, count_students_achieving_benchmark: [7, 11] },
          { udise_code: '99020102607', grade: 5, gender: 'F', subject_code: 'MATH', medium: 'ENG', lo_id: 'LO_MATH_5_01', lo_description: 'Student can perform addition of two-digit numbers', avg_percent: 74.0, count_students_achieving_benchmark: [6,  9] },
        ],
      },
      token,
    );
    assert(res.status === 200, `HTTP ${res.status}: ${JSON.stringify(res.body)}`);
    return { records_processed: res.body.records_processed };
  });

  // Close session (body must be absent — passing undefined skips JSON.stringify)
  await runTest('Close assessment session', async () => {
    const res = await request(
      'PATCH',
      `/api/v1/states/${STATE_ID}/assessments/${assessmentId}/status`,
      undefined,
      token,
    );
    assert(res.status === 200,               `HTTP ${res.status}: ${JSON.stringify(res.body)}`);
    assert(res.body?.status === 'Completed', `Expected Completed, got ${JSON.stringify(res.body)}`);
    return { status: res.body.status };
  });
}

// ─── Orchestrator ─────────────────────────────────────────────────────────────

async function main() {
  const arg = process.argv[2];

  if (arg && !VALID_SECTIONS.includes(arg)) {
    console.error(`Unknown section "${arg}". Valid options: ${VALID_SECTIONS.join(', ')}`);
    process.exit(1);
  }

  const runAll = !arg;

  console.log('\n╔══════════════════════════════════════════╗');
  console.log('║        nvsk_api — API Test Suite         ║');
  console.log('╚══════════════════════════════════════════╝');
  console.log(`\n  Base URL : ${BASE_URL}`);
  console.log(`  State    : ${STATE_ID}`);
  console.log(`  Schools  : ${TEST_SCHOOLS.join(', ')}`);
  console.log(`  Att. Date: ${ATTENDANCE_DATE}`);
  console.log(`  Running  : ${arg || 'all sections'}`);

  if (runAll || arg === 'auth') {
    const token = await runAuth();
    if (!token && runAll) {
      console.log('\n  [ABORT] Cannot continue without a valid token.\n');
      process.exit(1);
    }
  }

  if (runAll || arg === 'school-v1') {
    const token = await getToken().catch((err) => {
      console.error('\n  [ABORT] Could not fetch token:', err.message);
      process.exit(1);
    });
    await runSchoolV1(token);
  }

  if (runAll || arg === 'school-v2') {
    const token = await getToken().catch((err) => {
      console.error('\n  [ABORT] Could not fetch token:', err.message);
      process.exit(1);
    });
    await runSchoolV2(token);
  }

  if (runAll || arg === 'assessment') {
    const token = await getToken().catch((err) => {
      console.error('\n  [ABORT] Could not fetch token:', err.message);
      process.exit(1);
    });
    await runAssessment(token);
  }

  const total = passed + failed + skipped;
  console.log('\n' + '═'.repeat(52));
  console.log(`  Results: ${passed}/${total} passed  |  ${failed} failed  |  ${skipped} skipped`);
  console.log('═'.repeat(52) + '\n');

  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('\n[FATAL]', err);
  process.exit(1);
});
