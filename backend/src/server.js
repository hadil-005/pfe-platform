// =====================================================
// backend/src/server.js 
// First version of the server: just proves it works. 
// =====================================================
import express from "express"; 
// ---------- CONFIGURATION (change values here only) ---------
const PORT = 5000;  // the "door number" the server listens on
const APP_NAME = "PFE Platform API"; 
// ------------------------------------------------------------
const app = express();
// Hide the line "X-Powered-By: Express" (it reveals which te chnology we use)
app.disable("x-powered-by");
// A test route: when someone visits /api/health, we answer w ith a small message
app.get("/api/health", (req, res) => { 
    res.json({ 
        status: "ok", 
        app: APP_NAME, 
        time: new Date().toISOString(), 
    }); 
});
// Start listening 
app.listen(PORT, () => { 
    console.log(`${APP_NAME} is running on http://localhost:${PORT}`); 
});