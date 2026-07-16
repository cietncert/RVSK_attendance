/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
// eslint-disable-next-line import/no-extraneous-dependencies
const csv = require('csv-parser');
const { StateAcademicYearMaster } = require('../model');

/**
 * Script to dump State Academic Year Master data from CSV to database
 * Usage: node assessment/scripts/dump-state-academic-year-master.js
 *   <path-to-2024-25-csv> <path-to-2025-26-csv>
 */

const parseCSV = (filePath) => new Promise((resolve, reject) => {
  const results = [];
  fs.createReadStream(filePath)
    .pipe(csv())
    .on('data', (data) => results.push(data))
    .on('end', () => resolve(results))
    .on('error', (error) => reject(error));
});

/**
 * Validates date format (yyyy-mm-dd) and ensures the date is actually valid
 * (e.g., rejects 2024-04-31 since April only has 30 days)
 */
const isValidDateFormat = (dateString) => {
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(dateString)) {
    return false;
  }

  // Parse the date string components
  const [year, month, day] = dateString.split('-').map(Number);

  // Create a date object
  const date = new Date(year, month - 1, day); // month is 0-indexed in Date constructor

  // Check if the date is valid and matches the input string
  // This catches invalid dates like 2024-04-31 (April has 30 days)
  const isValid = date.getFullYear() === year
    && date.getMonth() === month - 1
    && date.getDate() === day;

  return isValid;
};

/**
 * Validates that exactly 12 months exist between start and end date
 * Academic year typically spans 12 calendar months (e.g., April 1 to March 31)
 */
const isExactly12Months = (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);

  // Calculate the expected end date (12 months after start)
  const expectedEnd = new Date(start);
  expectedEnd.setMonth(expectedEnd.getMonth() + 12);
  expectedEnd.setDate(expectedEnd.getDate() - 1); // Subtract 1 day to get last day of 12th month

  // Compare year, month, and day
  return end.getFullYear() === expectedEnd.getFullYear()
    && end.getMonth() === expectedEnd.getMonth()
    && end.getDate() === expectedEnd.getDate();
};

/**
 * Validates that dates match the academic year
 * For 2024-25: start date should be in 2024, end date should be in 2025
 * For 2025-26: start date should be in 2025, end date should be in 2026
 */
const validateDatesMatchAcademicYear = (startDate, endDate, academicYear) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const [startYear] = academicYear.split('-');
  const expectedStartYear = parseInt(startYear, 10);
  const expectedEndYear = expectedStartYear + 1;

  return start.getFullYear() === expectedStartYear && end.getFullYear() === expectedEndYear;
};

/**
 * Validates and prepares data for a single academic year CSV
 */
const validateAndPrepareAcademicYearData = (csvData, academicYear, csvFileName) => {
  const stateIds = new Set();
  const duplicates = [];
  const records = [];
  const errors = [];

  csvData.forEach((row, index) => {
    const rowNum = index + 2; // +2 because CSV has header and is 1-indexed

    // Get stateId (trim whitespace) - check multiple possible column names
    const stateId = row.stateId || row['State ID'] || row['State Code'] || row.state_id
      || row.StateId || row.state_code || null;
    const trimmedStateId = stateId ? stateId.trim() : null;

    // Get dates (trim whitespace)
    const startDateRaw = row['Academic Year Start'] || row.academic_year_start || null;
    const endDateRaw = row['Academic Year End'] || row.academic_year_end || null;
    const startDate = startDateRaw ? startDateRaw.trim() : null;
    const endDate = endDateRaw ? endDateRaw.trim() : null;

    // Validate required fields
    if (!trimmedStateId) {
      errors.push(`Row ${rowNum}: Missing stateId (State Code)`);
      return;
    }

    // Validate stateId is a 2-digit integer
    const stateIdRegex = /^\d{2}$/;
    if (!stateIdRegex.test(trimmedStateId)) {
      errors.push(
        `Row ${rowNum}: stateId must be a 2-digit integer. Got: ${trimmedStateId}`,
      );
      return;
    }

    if (!startDate || !endDate) {
      errors.push(`Row ${rowNum}: Missing start_date or end_date`);
      return;
    }

    // Check for duplicate stateId
    if (stateIds.has(trimmedStateId)) {
      duplicates.push({ row: rowNum, stateId: trimmedStateId });
      return;
    }

    // Validate date format
    if (!isValidDateFormat(startDate)) {
      errors.push(`Row ${rowNum}: Invalid start_date format. Expected yyyy-mm-dd, got: ${startDate}`);
      return;
    }

    if (!isValidDateFormat(endDate)) {
      errors.push(`Row ${rowNum}: Invalid end_date format. Expected yyyy-mm-dd, got: ${endDate}`);
      return;
    }

    // Validate end date is after start date
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (end <= start) {
      errors.push(`Row ${rowNum}: end_date must be after start_date`);
      return;
    }

    // Validate exactly 12 months
    if (!isExactly12Months(startDate, endDate)) {
      errors.push(`Row ${rowNum}: Period between start_date and end_date must be exactly 12 months`);
      return;
    }

    // Validate dates match academic year
    if (!validateDatesMatchAcademicYear(startDate, endDate, academicYear)) {
      errors.push(
        `Row ${rowNum}: Dates do not match academic year ${academicYear}. `
        + `Start date should be in ${academicYear.split('-')[0]}, end date should be in ${parseInt(academicYear.split('-')[0], 10) + 1}`,
      );
      return;
    }

    // All validations passed
    stateIds.add(trimmedStateId);
    records.push({
      stateId: trimmedStateId,
      academicYear,
      startDate,
      endDate,
    });
  });

  // Report duplicates
  if (duplicates.length > 0) {
    console.error(`❌ Duplicate stateId found in ${csvFileName}:`);
    duplicates.forEach((dup) => {
      console.error(`   Row ${dup.row}: ${dup.stateId}`);
    });
    throw new Error(`Duplicate stateId found in ${csvFileName}. Please fix duplicates before proceeding.`);
  }

  // Report validation errors
  if (errors.length > 0) {
    console.error(`❌ Validation errors in ${csvFileName}:`);
    errors.forEach((error) => {
      console.error(`   ${error}`);
    });
    throw new Error(`Validation errors found in ${csvFileName}. Please fix errors before proceeding.`);
  }

  return records;
};

/**
 * Validates continuity between two academic years
 * For a state, if 2024-25 ends on 2025-05-31, then 2025-26 should start on 2025-06-01
 */
const validateContinuity = (records2024, records2025) => {
  const errors = [];
  const records2024Map = new Map();
  const records2025Map = new Map();

  // Create maps for quick lookup
  records2024.forEach((record) => {
    records2024Map.set(record.stateId, record);
  });

  records2025.forEach((record) => {
    records2025Map.set(record.stateId, record);
  });

  // Check continuity for each state
  records2024Map.forEach((record2024, stateId) => {
    const record2025 = records2025Map.get(stateId);

    if (!record2025) {
      errors.push(`State ${stateId}: Found in 2024-25 but not in 2025-26`);
      return;
    }

    // Calculate next day after 2024-25 end date
    const endDate2024 = new Date(record2024.endDate);
    const nextDay = new Date(endDate2024);
    nextDay.setDate(nextDay.getDate() + 1);
    const expectedStartDate2025 = nextDay.toISOString().split('T')[0];

    if (record2025.startDate !== expectedStartDate2025) {
      errors.push(
        `State ${stateId}: Continuity issue. 2024-25 ends on ${record2024.endDate}, `
        + `so 2025-26 should start on ${expectedStartDate2025}, but got ${record2025.startDate}`,
      );
    }
  });

  // Check if any state exists only in 2025-26
  records2025Map.forEach((record2025, stateId) => {
    if (!records2024Map.has(stateId)) {
      errors.push(`State ${stateId}: Found in 2025-26 but not in 2024-25`);
    }
  });

  if (errors.length > 0) {
    console.error('❌ Continuity validation errors:');
    errors.forEach((error) => {
      console.error(`   ${error}`);
    });
    throw new Error('Continuity validation failed. Academic years must be in sequence without gaps.');
  }
};

/**
 * Dumps State Academic Year Master data
 */
const dumpStateAcademicYearMaster = async (csv2024Path, csv2025Path) => {
  try {
    console.log('📖 Reading CSV files...');
    const csv2024Data = await parseCSV(csv2024Path);
    const csv2025Data = await parseCSV(csv2025Path);
    console.log(`✅ Parsed ${csv2024Data.length} rows from 2024-25 CSV`);
    console.log(`✅ Parsed ${csv2025Data.length} rows from 2025-26 CSV`);

    console.log('🔍 Validating 2024-25 data...');
    const records2024 = validateAndPrepareAcademicYearData(
      csv2024Data,
      '2024-25',
      path.basename(csv2024Path),
    );
    console.log(`✅ Validated ${records2024.length} records for 2024-25`);

    console.log('🔍 Validating 2025-26 data...');
    const records2025 = validateAndPrepareAcademicYearData(
      csv2025Data,
      '2025-26',
      path.basename(csv2025Path),
    );
    console.log(`✅ Validated ${records2025.length} records for 2025-26`);

    console.log('🔍 Validating continuity between academic years...');
    validateContinuity(records2024, records2025);
    console.log('✅ Continuity validation passed');

    console.log('💾 Inserting 2024-25 data into database...');
    const result2024 = await StateAcademicYearMaster.bulkCreate(records2024, {
      updateOnDuplicate: ['startDate', 'endDate', 'updatedAt'],
      returning: true,
    });
    console.log(`✅ Successfully inserted/updated ${result2024.length} records for 2024-25`);

    console.log('💾 Inserting 2025-26 data into database...');
    const result2025 = await StateAcademicYearMaster.bulkCreate(records2025, {
      updateOnDuplicate: ['startDate', 'endDate', 'updatedAt'],
      returning: true,
    });
    console.log(`✅ Successfully inserted/updated ${result2025.length} records for 2025-26`);

    console.log('🎉 State Academic Year Master data dump completed!');
    console.log(`   Total records: ${result2024.length + result2025.length}`);
  } catch (error) {
    console.error('❌ Error dumping State Academic Year Master data:', error.message);
    if (error.stack) {
      console.error(error.stack);
    }
    process.exit(1);
  }
};

// Main execution
const csv2024Path = process.argv[2];
const csv2025Path = process.argv[3];

if (!csv2024Path || !csv2025Path) {
  console.error('❌ Usage: node assessment/scripts/dump-state-academic-year-master.js '
    + '<path-to-2024-25-csv> <path-to-2025-26-csv>');
  console.error('   If CSVs are in root directory (run from project root):');
  const exampleMsg = '   node assessment/scripts/dump-state-academic-year-master.js '
    + '"RVSK Subject, Medium and AY Master - AY Master 2024-25.csv" '
    + '"RVSK Subject, Medium and AY Master - AY Master 2025-26.csv"';
  console.error(exampleMsg);
  process.exit(1);
}

const absolutePath2024 = path.isAbsolute(csv2024Path)
  ? csv2024Path
  : path.join(process.cwd(), csv2024Path);
const absolutePath2025 = path.isAbsolute(csv2025Path)
  ? csv2025Path
  : path.join(process.cwd(), csv2025Path);

if (!fs.existsSync(absolutePath2024)) {
  console.error(`❌ CSV file not found: ${absolutePath2024}`);
  process.exit(1);
}

if (!fs.existsSync(absolutePath2025)) {
  console.error(`❌ CSV file not found: ${absolutePath2025}`);
  process.exit(1);
}

dumpStateAcademicYearMaster(absolutePath2024, absolutePath2025)
  .then(() => {
    console.log('✅ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Script failed:', error.message);
    process.exit(1);
  });
