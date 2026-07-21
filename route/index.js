const { Router } = require('express');

const schoolRouter = require('../school/route');
const assessmentRouter = require('../assessment/route');
const dataRouter = require('../fetch-data/route');
const adminRouter = require('../admin/route');

const router = Router();

router.use('/api', schoolRouter);
router.use('/api', assessmentRouter);
router.use('/api/data', dataRouter);
router.use('/api', adminRouter);

module.exports = router;
