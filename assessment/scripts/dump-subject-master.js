/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
// eslint-disable-next-line import/no-extraneous-dependencies
const csv = require('csv-parser');
const { SubjectMaster } = require('../model');

/**
 * Script to dump Subject Master data from CSV to database
 * Usage: node assessment/scripts/dump-subject-master.js <path-to-csv-file>
 */

const parseCSV = (filePath) => new Promise((resolve, reject) => {
  const results = [];
  fs.createReadStream(filePath)
    .pipe(csv())
    .on('data', (data) => results.push(data))
    .on('end', () => resolve(results))
    .on('error', (error) => reject(error));
});

const validateAndPrepareData = (csvData) => {
  const subjectCodes = new Set();
  const subjectNames = new Set();
  const duplicates = {
    codes: [],
    names: [],
  };
  const records = [];

  // Process each row
  csvData.forEach((row, index) => {
    // Get subjectCode from "Subject Code" column (trim whitespace)
    const subjectCode = row['Subject Code'] ? row['Subject Code'].trim() : null;
    // Get subjectName from "Subject Name" column (trim whitespace)
    const subjectName = row['Subject Name'] ? row['Subject Name'].trim() : null;

    // Skip rows with missing required fields
    if (!subjectCode || !subjectName) {
      console.warn(`⚠️  Row ${index + 2} skipped: Missing subjectCode or subjectName`);
      return;
    }

    // Check for duplicate subjectCode
    if (subjectCodes.has(subjectCode)) {
      duplicates.codes.push({ row: index + 2, subjectCode });
      return;
    }

    // Check for duplicate subjectName
    if (subjectNames.has(subjectName)) {
      duplicates.names.push({ row: index + 2, subjectName });
      return;
    }

    // Add to sets and records
    subjectCodes.add(subjectCode);
    subjectNames.add(subjectName);

    records.push({
      subjectCode,
      subjectName,
      isActive: true, // Default value
    });
  });

  // Report duplicates if any
  if (duplicates.codes.length > 0) {
    console.error('❌ Duplicate subjectCode found:');
    duplicates.codes.forEach((dup) => {
      console.error(`   Row ${dup.row}: ${dup.subjectCode}`);
    });
    throw new Error('Duplicate subjectCode found in CSV. Please fix duplicates before proceeding.');
  }

  if (duplicates.names.length > 0) {
    console.error('❌ Duplicate subjectName found:');
    duplicates.names.forEach((dup) => {
      console.error(`   Row ${dup.row}: ${dup.subjectName}`);
    });
    throw new Error('Duplicate subjectName found in CSV. Please fix duplicates before proceeding.');
  }

  return records;
};

const dumpSubjectMaster = async (csvFilePath) => {
  try {
    console.log('📖 Reading CSV file...');
    const csvData = await parseCSV(csvFilePath);
    console.log(`✅ Parsed ${csvData.length} rows from CSV`);

    console.log('🔍 Validating data (checking for duplicates, trimming values)...');
    const records = validateAndPrepareData(csvData);
    console.log(`✅ Validated ${records.length} records`);

    console.log('💾 Inserting data into database...');
    // Use bulkCreate with updateOnDuplicate to handle existing records
    const result = await SubjectMaster.bulkCreate(records, {
      updateOnDuplicate: ['subjectName', 'isActive', 'updatedAt'],
      returning: true,
    });

    console.log(`✅ Successfully inserted/updated ${result.length} records into subject_master table`);
    console.log('🎉 Subject Master data dump completed!');
  } catch (error) {
    console.error('❌ Error dumping Subject Master data:', error.message);
    if (error.stack) {
      console.error(error.stack);
    }
    process.exit(1);
  }
};

// Main execution
const csvFilePath = process.argv[2];

if (!csvFilePath) {
  console.error('❌ Usage: node assessment/scripts/dump-subject-master.js <path-to-csv-file>');
  console.error('   If CSV is in root directory (run from project root):');
  const exampleMsg = '   node assessment/scripts/dump-subject-master.js '
    + '"RVSK Subject, Medium and AY Master - Subject Master.csv"';
  console.error(exampleMsg);
  process.exit(1);
}

const absolutePath = path.isAbsolute(csvFilePath)
  ? csvFilePath
  : path.join(process.cwd(), csvFilePath);

if (!fs.existsSync(absolutePath)) {
  console.error(`❌ CSV file not found: ${absolutePath}`);
  process.exit(1);
}

dumpSubjectMaster(absolutePath)
  .then(() => {
    console.log('✅ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Script failed:', error.message);
    process.exit(1);
  });
