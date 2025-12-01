// --- vector-db.js ---
const fs = require('fs');
const path = require('path');
const { GoogleGenerativeAI } = require("@google/generative-ai");

class VectorDB {
    constructor(apiKey, userDataPath) {
        if (!apiKey) {
            console.error("VectorDB Error: API Key is missing.");
            return;
        }
        this.genAI = new GoogleGenerativeAI(apiKey);
        // We use a specific model optimized for "Embedding" (Text to Math)
        this.model = this.genAI.getGenerativeModel({ model: "text-embedding-004" });
        this.filePath = path.join(userDataPath, 'bionic-memory.json');
        this.memory = this.loadMemory();
        console.log(`[Hippocampus] Online. Loaded ${this.memory.length} memories.`);
    }

    // --- FILE I/O ---
    loadMemory() {
        if (fs.existsSync(this.filePath)) {
            try {
                return JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
            } catch (e) { return []; }
        }
        return [];
    }

    saveMemory() {
        fs.writeFileSync(this.filePath, JSON.stringify(this.memory, null, 2));
    }

    // --- THE MATH (Cosine Similarity) ---
    cosineSimilarity(vecA, vecB) {
        let dotProduct = 0;
        let magA = 0;
        let magB = 0;
        for (let i = 0; i < vecA.length; i++) {
            dotProduct += vecA[i] * vecB[i];
            magA += vecA[i] * vecA[i];
            magB += vecB[i] * vecB[i];
        }
        return dotProduct / (Math.sqrt(magA) * Math.sqrt(magB));
    }

    // --- CORE FUNCTIONS ---

    // 1. MEMORIZE
    async add(text, metadata = {}) {
        if (!text || text.length < 5) return; 

        try {
            const result = await this.model.embedContent(text);
            const vector = result.embedding.values;
            
            const record = {
                id: Date.now(),
                text: text,
                vector: vector,
                metadata: metadata,
                timestamp: new Date().toISOString()
            };
            
            this.memory.push(record);
            this.saveMemory();
            console.log(`[Memory] Saved: "${text.substring(0, 30)}..."`);
        } catch (e) {
            console.error("[Memory Error]", e);
        }
    }

    // 2. RECALL
    async search(query, limit = 5) {
        try {
            const result = await this.model.embedContent(query);
            const queryVector = result.embedding.values;

            const scored = this.memory.map(record => {
                return {
                    text: record.text,
                    metadata: record.metadata,
                    score: this.cosineSimilarity(queryVector, record.vector)
                };
            });

            return scored
                .filter(r => r.score > 0.40) 
                .sort((a, b) => b.score - a.score)
                .slice(0, limit);
        } catch (e) {
            return [];
        }
    }
}

// CRITICAL: Must be direct export
module.exports = VectorDB;