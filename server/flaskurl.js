// Base URL of the Python AI service. Accepts "host:port" or a full URL.
let url = (process.env.FLASK_URL || 'http://127.0.0.1:5000').trim().replace(/\/+$/, '');
if (!/^https?:\/\//i.test(url)) url = `http://${url}`;

module.exports = { FLASK_URL: url };
