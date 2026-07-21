const httpStatus = require('http-status');
const dataService = require('../service');

const fetchData = async (req, res) => {
  const {
    dbName,
    sqlQuery,
    limit,
  } = req.body;
  try {
    const { statusCode, errorType, result = null } = await dataService.fetchData(dbName, sqlQuery, limit);
    const status = statusCode === 200 ? httpStatus.OK : httpStatus.BAD_REQUEST;
    res.status(status).json({
      statusCode,
      errorType,
      sqlResult: result,
    });
  } catch (err) {
    res.status(500).json({ message: 'Internal Server Error' });
  }
};

module.exports = {
  fetchData,
};
