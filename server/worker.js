require('dotenv').config();
const { Worker } = require('bullmq');
const axios = require('axios');
const { createConnection } = require('./redisconfig');
const { FLASK_URL } = require('./flaskurl');

function startWorker() {
    const worker = new Worker("pdfQueue", async (job) => {
        console.log("Received job:", job.id, job.data.name);

        try {
            const res = await axios.post(`${FLASK_URL}/savedoc`, { url: job.data.path, id: job.data.id }, {
                headers: { 'Content-Type': 'application/json' },
                timeout: 10 * 60 * 1000,
            });
            console.log("Success:", res.data);
            // Becomes job.returnvalue, which /status hands to the client.
            return { store: res.data.store, pages: res.data.pages, chunks: res.data.chunks };
        } catch (err) {
            const msg = err.response?.data?.error || err.message;
            console.error("Processing error:", msg);
            throw new Error(msg); // marks the job as failed so the client can show it
        }
    }, { connection: createConnection(), concurrency: 2 });

    worker.on('ready', () => console.log('Worker listening on pdfQueue'));
    worker.on('error', (err) => console.error('Worker error:', err.message));
    return worker;
}

// `node worker.js` runs it standalone; server.js can also start it in-process (RUN_WORKER=true).
if (require.main === module) startWorker();

module.exports = { startWorker };

// await cloudinary.uploader.destroy(job.data.public_id, {
//   resource_type: "raw"
// });
