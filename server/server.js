require('dotenv').config();
const express = require('express');
const app = express();
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const axios = require('axios');
const { Queue } = require('bullmq');
const { createConnection } = require('./redisconfig');
const { FLASK_URL } = require('./flaskurl');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('./cloudinary.js');
const { v4: uuidv4 } = require('uuid');

const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// bull mq
const pdfQueue = new Queue("pdfQueue", { connection: createConnection() });

// One process can host both the API and the worker (handy on hosts that bill workers separately).
if (process.env.RUN_WORKER === 'true') require('./worker').startWorker();

// storage
const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'uploads',
    resource_type: "raw",
    allowed_formats: ["pdf"]
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf' || /\.pdf$/i.test(file.originalname)) return cb(null, true);
    cb(new Error('Only PDF files are allowed'));
  },
});


app.get('/health', (req, res) => res.json({ ok: true }));

// Wakes the AI service too (free hosts sleep when idle); the client can call this on load.
app.get('/health/ai', async (req, res) => {
  try {
    await axios.get(`${FLASK_URL}/health`, { timeout: 90000 });
    res.json({ ok: true });
  } catch {
    res.status(502).json({ ok: false });
  }
});


app.post('/uploadfile', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "No file uploaded" });

  const jobid = uuidv4();

  await pdfQueue.add("file", {
    path: req.file.path,
    public_id: req.file.filename,
    name: req.file.originalname,
    id: jobid,
  }, { jobId: jobid, removeOnComplete: { age: 24 * 3600 }, removeOnFail: { age: 24 * 3600 } });

  return res.json({ message: "File uploaded successfully", filepath: req.file.path, id: jobid });
});


// Processing status of an uploaded document: waiting | active | completed | failed
app.get('/status/:id', async (req, res) => {
  const job = await pdfQueue.getJob(req.params.id);
  if (!job) return res.status(404).json({ state: 'not_found' });

  const state = await job.getState();
  return res.json({
    state,
    store: job.returnvalue?.store,
    pages: job.returnvalue?.pages,
    error: state === 'failed' ? job.failedReason : undefined,
  });
});


// Kept for older clients: resolves an upload id to its vector store.
app.get('/getstore', async (req, res) => {
  const job = req.query.id && await pdfQueue.getJob(req.query.id);
  return res.json({ store: job?.returnvalue?.store ?? null });
});


app.post('/ask', async (req, res) => {
  const { question, store } = req.body || {};
  if (!question || !store) return res.status(400).json({ error: "question and store are required" });

  try {
    const r = await axios.post(`${FLASK_URL}/askquestion`, { question, store }, { timeout: 120000 });
    return res.json(r.data);
  } catch (err) {
    const status = err.response?.status || 502;
    const error = err.response?.data?.error || "The AI service is not reachable. Is the Python server running?";
    return res.status(status).json({ error });
  }
});


// Multer / upload errors -> JSON instead of an HTML page
app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(400).json({ message: err.message });
});


app.listen(PORT, () => {
  console.log(`Running on port ${PORT}`);
});
