/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
// eslint-disable-next-line import/no-extraneous-dependencies
const csv = require('csv-parser');
const { MediumMaster } = require('../model');

/**
 * Script to dump Medium Master data from CSV to database
 * Usage: node assessment/scripts/dump-medium-master.js <path-to-csv-file>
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
  const mediumCodes = new Set();
  const mediumNames = new Set();
  const duplicates = {
    codes: [],
    names: [],
  };
  const records = [];

  // Process each row
  csvData.forEach((row, index) => {
    // Get mediumCode from "Code" column (trim whitespace)
    const mediumCode = row.Code ? row.Code.trim() : null;
    // Get mediumName from "Medium" column (trim whitespace)
    const mediumName = row.Medium ? row.Medium.trim() : null;

    // Skip rows with missing required fields
    if (!mediumCode || !mediumName) {
      console.warn(`⚠️  Row ${index + 2} skipped: Missing mediumCode or mediumName`);
      return;
    }

    // Check for duplicate mediumCode
    if (mediumCodes.has(mediumCode)) {
      duplicates.codes.push({ row: index + 2, mediumCode });
      return;
    }

    // Check for duplicate mediumName
    if (mediumNames.has(mediumName)) {
      duplicates.names.push({ row: index + 2, mediumName });
      return;
    }

    // Add to sets and records
    mediumCodes.add(mediumCode);
    mediumNames.add(mediumName);

    records.push({
      mediumCode,
      mediumName,
      isActive: true, // Default value
    });
  });

  // Report duplicates if any
  if (duplicates.codes.length > 0) {
    console.error('❌ Duplicate mediumCode found:');
    duplicates.codes.forEach((dup) => {
      console.error(`   Row ${dup.row}: ${dup.mediumCode}`);
    });
    throw new Error('Duplicate mediumCode found in CSV. Please fix duplicates before proceeding.');
  }

  if (duplicates.names.length > 0) {
    console.error('❌ Duplicate mediumName found:');
    duplicates.names.forEach((dup) => {
      console.error(`   Row ${dup.row}: ${dup.mediumName}`);
    });
    throw new Error('Duplicate mediumName found in CSV. Please fix duplicates before proceeding.');
  }

  return records;
};

const dumpMediumMaster = async (csvFilePath) => {
  try {
    console.log('📖 Reading CSV file...');
    const csvData = await parseCSV(csvFilePath);
    console.log(`✅ Parsed ${csvData.length} rows from CSV`);

    console.log('🔍 Validating data (checking for duplicates, trimming values)...');
    const records = validateAndPrepareData(csvData);
    console.log(`✅ Validated ${records.length} records`);

    console.log('💾 Inserting data into database...');
    // Use bulkCreate with updateOnDuplicate to handle existing records
    const result = await MediumMaster.bulkCreate(records, {
      updateOnDuplicate: ['mediumName', 'isActive', 'updatedAt'],
      returning: true,
    });

    console.log(`✅ Successfully inserted/updated ${result.length} records into medium_master table`);
    console.log('🎉 Medium Master data dump completed!');
  } catch (error) {
    console.error('❌ Error dumping Medium Master data:', error.message);
    if (error.stack) {
      console.error(error.stack);
    }
    process.exit(1);
  }
};

// Main execution
const csvFilePath = process.argv[2];

if (!csvFilePath) {
  console.error('❌ Usage: node assessment/scripts/dump-medium-master.js <path-to-csv-file>');
  console.error('   If CSV is in root directory (run from project root):');
  const exampleMsg = '   node assessment/scripts/dump-medium-master.js '
    + '"RVSK Subject, Medium and AY Master - Medium Master.csv"';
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

dumpMediumMaster(absolutePath)
  .then(() => {
    console.log('✅ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Script failed:', error.message);
    process.exit(1);
  });
