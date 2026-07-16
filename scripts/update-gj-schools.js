const XLSX = require('xlsx');
const { School } = require('../school/model');

async function uploadSchoolDataFromExcel(filePath) {
  const stateCodeSet = new Set([
    '24', '30', '27', '05', '35', '28', '12', '18', '10', '04', '22', '25', '26',
    '07', '06', '02', '01', '20', '29', '32', '37', '31', '23', '14', '17', '15',
    '13', '21', '34', '03', '08', '11', '33', '36', '19', '16', '09',
  ]);
  try {
    const workbook = XLSX.readFile(filePath);
    const sheetNameList = workbook.SheetNames;
    const xlData = XLSX.utils.sheet_to_json(workbook.Sheets[sheetNameList[0]]);
    const formattedData = xlData.map((row) => {
      const udiseCode = String(row['udise_code']);
      const stateCode = String(row['state_id']);
      if (!(udiseCode.startsWith(stateCode) && stateCodeSet.has(stateCode))) throw Error(JSON.stringify({ code: 1, details: `Invalid Entry for udiseCode: ${udiseCode}` }));
      const item = {
        udiseCode: row['udise_code'],
        schoolName: row['school_name'],
        clusterId: row['cluster_id'] ? row['cluster_id'] : null,
        clusterName: row['cluster_name'] ? row['cluster_name'] : null,
        blockId: row['block_id'],
        blockName: row['block_name'],
        districtId: row['district_id'],
        districtName: row['district_name'],
        stateId: row['state_id'],
        stateName: row['state_name'],
        latitude: row['latitude'] ? parseFloat(row['latitude']) : null,
        longitude: row['longitude'] ? parseFloat(row['longitude']) : null,
        schoolManagement: row['school_management'],
        schoolType: row['school_type'],
        isActive: row['is_active'] === 1,
        totalStudents: null,
        totalTeachers: null,
        enrollmentUpdatedAt: null,
      };
      return item;
    });
    await School.bulkCreate(formattedData, {
      updateOnDuplicate: [
        'schoolName',
        'clusterId',
        'clusterName',
        'blockId',
        'blockName',
        'districtId',
        'districtName',
        'stateId',
        'stateName',
        'latitude',
        'longitude',
        'schoolManagement',
        'schoolType',
        'isActive',
      ],
    });
    console.log(
      `${formattedData.length} records have been inserted/updated successfully.`,
    );
  } catch (error) {
    console.error(error);
  }
}

uploadSchoolDataFromExcel('/Users/kartikkapil/Downloads/Attendance UDISE Master_Latest.xlsx');
