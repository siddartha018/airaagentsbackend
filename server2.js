import express from 'express';
import multer from 'multer';
// import path from 'path';
import fs from 'fs';
import { MongoClient } from 'mongodb';
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { getEmbedding } from './get-embeddings.js';
import { getQueryResultsHR, getQueryResultsSales, getQueryResultsProcurement } from './retrieve-documents.js';
// import { ChatOpenAI } from "@langchain/openai";
import cors from 'cors';
import 'dotenv/config';
// import Groq from 'groq-sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';

const app = express();
const upload = multer({ dest: 'uploads/' });
const PORT = process.env.PORT || 3002;

// Middleware
app.use(cors());
app.use(express.json());

// Function to seed API keys into the database
async function seedApiKeysHR() {
  const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
  try {
    await client.connect();
    const db = client.db("aira-hr");
    const collection = db.collection("apikeys");
    
    // Check if API keys already exist
    const count = await collection.countDocuments();
    if (count === 0) {
      // Add some sample API keys
      const apiKeys = [
        { key: "demo-key-123", createdAt: new Date(), active: true, description: "Demo API Key" },
        { key: "test-key-456", createdAt: new Date(), active: true, description: "Test API Key" },
        { key: "admin-key-789", createdAt: new Date(), active: true, description: "Admin API Key" }
      ];
      
      await collection.insertMany(apiKeys);
      console.log("API keys seeded successfully");
    } else {
      console.log("API keys already exist, skipping seed");
    }
  } catch (err) {
    console.error("Error seeding API keys:", err);
  } finally {
    await client.close();
  }
}

async function seedApiKeysSales() {
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-sales");
      const collection = db.collection("apikeys");
      
      // Check if API keys already exist
      const count = await collection.countDocuments();
      if (count === 0) {
        // Add some sample API keys
        const apiKeys = [
          { key: "demo-key-123", createdAt: new Date(), active: true, description: "Demo API Key" },
          { key: "test-key-456", createdAt: new Date(), active: true, description: "Test API Key" },
          { key: "admin-key-789", createdAt: new Date(), active: true, description: "Admin API Key" }
        ];
        
        await collection.insertMany(apiKeys);
        console.log("API keys seeded successfully");
      } else {
        console.log("API keys already exist, skipping seed");
      }
    } catch (err) {
      console.error("Error seeding API keys:", err);
    } finally {
      await client.close();
    }
  }

  async function seedApiKeysProcurement() {
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-procurement");
      const collection = db.collection("apikeys");
      
      // Check if API keys already exist
      const count = await collection.countDocuments();
      if (count === 0) {
        // Add some sample API keys
        const apiKeys = [
          { key: "demo-key-123", createdAt: new Date(), active: true, description: "Demo API Key" },
          { key: "test-key-456", createdAt: new Date(), active: true, description: "Test API Key" },
          { key: "admin-key-789", createdAt: new Date(), active: true, description: "Admin API Key" }
        ];
        
        await collection.insertMany(apiKeys);
        console.log("API keys seeded successfully");
      } else {
        console.log("API keys already exist, skipping seed");
      }
    } catch (err) {
      console.error("Error seeding API keys:", err);
    } finally {
      await client.close();
    }
  }

// 1. PDF Upload & Ingest
app.post('/api/ingest-hr', upload.single('pdf'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No PDF file uploaded' });
  }
  const filePath = req.file.path;
  const originalName = req.file.originalname;
  const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
  try {
    const loader = new PDFLoader(filePath);
    const data = await loader.load();
    const textSplitter = new RecursiveCharacterTextSplitter({ chunkSize: 400, chunkOverlap: 20 });
    const docs = await textSplitter.splitDocuments(data);
    await client.connect();
    const db = client.db("aira-hr");
    const collection = db.collection("test");
    const insertDocuments = [];
    await Promise.all(docs.map(async doc => {
      const embedding = await getEmbedding(doc.pageContent);
      // Store original file name in metadata
      doc.metadata = {
        ...doc.metadata,
        source: originalName,
        filename: originalName
      };
      insertDocuments.push({ document: doc, embedding });
    }));
    await collection.insertMany(insertDocuments, { ordered: false });
    res.json({ message: 'PDF ingested and chunked successfully', chunks: docs.length });
  } catch (err) {
    console.error('Error processing PDF:', err);
    res.status(500).json({ error: err.message });
  } finally {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    await client.close();
  }
});

app.post('/api/ingest-sales', upload.single('pdf'), async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No PDF file uploaded' });
    }
    const filePath = req.file.path;
    const originalName = req.file.originalname;
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      const loader = new PDFLoader(filePath);
      const data = await loader.load();
      const textSplitter = new RecursiveCharacterTextSplitter({ chunkSize: 400, chunkOverlap: 20 });
      const docs = await textSplitter.splitDocuments(data);
      await client.connect();
      const db = client.db("aira-sales");
      const collection = db.collection("test");
      const insertDocuments = [];
      await Promise.all(docs.map(async doc => {
        const embedding = await getEmbedding(doc.pageContent);
        // Store original file name in metadata
        doc.metadata = {
          ...doc.metadata,
          source: originalName,
          filename: originalName
        };
        insertDocuments.push({ document: doc, embedding });
      }));
      await collection.insertMany(insertDocuments, { ordered: false });
      res.json({ message: 'PDF ingested and chunked successfully', chunks: docs.length });
    } catch (err) {
      console.error('Error processing PDF:', err);
      res.status(500).json({ error: err.message });
    } finally {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      await client.close();
    }
  });

  app.post('/api/ingest-procurement', upload.single('pdf'), async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No PDF file uploaded' });
    }
    const filePath = req.file.path;
    const originalName = req.file.originalname;
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      const loader = new PDFLoader(filePath);
      const data = await loader.load();
      const textSplitter = new RecursiveCharacterTextSplitter({ chunkSize: 400, chunkOverlap: 20 });
      const docs = await textSplitter.splitDocuments(data);
      await client.connect();
      const db = client.db("aira-procurement");
      const collection = db.collection("test");
      const insertDocuments = [];
      await Promise.all(docs.map(async doc => {
        const embedding = await getEmbedding(doc.pageContent);
        // Store original file name in metadata
        doc.metadata = {
          ...doc.metadata,
          source: originalName,
          filename: originalName
        };
        insertDocuments.push({ document: doc, embedding });
      }));
      await collection.insertMany(insertDocuments, { ordered: false });
      res.json({ message: 'PDF ingested and chunked successfully', chunks: docs.length });
    } catch (err) {
      console.error('Error processing PDF:', err);
      res.status(500).json({ error: err.message });
    } finally {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      await client.close();
    }
  });

// 2. Query & Retrieve Documents
app.post('/api/chat-hr', async (req, res) => {
  const { query } = req.body;
  if (!query) {
    return res.status(400).json({ error: 'Query is required' });
  }
  try {
    const documents = await getQueryResultsHR(query);
    let textDocuments = "";
    documents.forEach(doc => {
      textDocuments += doc.document.pageContent + " ";
    });
    const prompt = `Answer the following question based on the provided context.\nIf you cannot answer based on the context, say \"I cannot find relevant information for this query.\"\n\nQuestion: ${query}\n\nContext: ${textDocuments}`;
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
    const result = await model.generateContent(prompt);
    const response = result.response.text();
    res.json({ 
      response,
      sources: documents.map(doc => ({
        text: doc.document.pageContent,
        metadata: doc.document.metadata
      }))
    });
  } catch (err) {
    console.error('Error in chat API:', err);
    res.status(500).json({ error: err.message });
  }
});
app.post('/api/chat-sales', async (req, res) => {
    const { query } = req.body;
    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }
    try {
      const documents = await getQueryResultsSales(query);
      let textDocuments = "";
      documents.forEach(doc => {
        textDocuments += doc.document.pageContent + " ";
      });
      const prompt = `Answer the following question based on the provided context.\nIf you cannot answer based on the context, say \"I cannot find relevant information for this query.\"\n\nQuestion: ${query}\n\nContext: ${textDocuments}`;
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
      const result = await model.generateContent(prompt);
      const response = result.response.text();
      res.json({ 
        response,
        sources: documents.map(doc => ({
          text: doc.document.pageContent,
          metadata: doc.document.metadata
        }))
      });
    } catch (err) {
      console.error('Error in chat API:', err);
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/chat-procurement', async (req, res) => {
    const { query } = req.body;
    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }
    try {
      const documents = await getQueryResultsProcurement(query);
      let textDocuments = "";
      documents.forEach(doc => {
        textDocuments += doc.document.pageContent + " ";
      });
      const prompt = `Answer the following question based on the provided context.\nIf you cannot answer based on the context, say \"I cannot find relevant information for this query.\"\n\nQuestion: ${query}\n\nContext: ${textDocuments}`;
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
      const result = await model.generateContent(prompt);
      const response = result.response.text();
      res.json({ 
        response,
        sources: documents.map(doc => ({
          text: doc.document.pageContent,
          metadata: doc.document.metadata
        }))
      });
    } catch (err) {
      console.error('Error in chat API:', err);
      res.status(500).json({ error: err.message });
    }
  });

// 3. Streaming Chat Response
app.post('/api/chat-stream-hr', async (req, res) => {
  const { query } = req.body;
  if (!query) {
    return res.status(400).json({ error: 'Query is required' });
  }
  try {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const sendEvent = (type, data) => {
      const event = { type, ...data };
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    const documents = await getQueryResultsHR(query);
    console.log('getQueryResultsHR returned', documents.length, 'documents');
    if (documents.length > 0) {
      console.log('First document:', JSON.stringify(documents[0], null, 2));
    }
    // Filter out any docs that are missing document or pageContent
    const validDocuments = (documents || []).filter(doc => doc && doc.document && doc.document.pageContent);
    if (validDocuments.length === 0) {
      console.warn('No valid documents with pageContent found for query:', query);
      sendEvent('error', { error: 'No relevant context found for your query. Please try a different question or check your knowledge base.' });
      res.end();
      return;
    }
    const sources = validDocuments.map(doc => ({ text: doc.document.pageContent, metadata: doc.document.metadata }));
    sendEvent('sources', { sources });
    await new Promise(resolve => setTimeout(resolve, 200));
    let textDocuments = "";
    validDocuments.forEach(doc => { textDocuments += doc.document.pageContent + " "; });
    const prompt = `Answer the following question based on the provided context. Provide a detailed, multi-paragraph answer with as much relevant information as possible.\nIf you cannot answer based on the context, say \"I cannot find relevant information for this query.\"\n\nQuestion: ${query}\n\nContext: ${textDocuments}`;
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
    const result = await model.generateContent(prompt);
    const response = result.response.text();
    let cleanResponse = response;
    const queryLower = query.toLowerCase().trim();
    const responseLower = response.toLowerCase().trim();
    if (responseLower.startsWith(queryLower)) {
      cleanResponse = response.substring(query.length).trim();
    }
    const sentences = cleanResponse.match(/[^.!?]+[.!?]+|\s*[.!?]+\s*|\s*$/g) || [];
    const chunks = sentences.length > 0 ? sentences : cleanResponse.match(/(.{1,20}(?:\s|$))/g) || [];
    for (const chunk of chunks) {
      if (chunk.trim() === '') continue;
      sendEvent('token', { content: chunk.trim() });
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    sendEvent('sources', { sources });
    await new Promise(resolve => setTimeout(resolve, 100));
    sendEvent('done', {});
    res.end();
  } catch (err) {
    console.error('Error in streaming chat API:', err);
    const errorEvent = { type: 'error', error: err.message };
    res.write(`data: ${JSON.stringify(errorEvent)}\n\n`);
    res.end();
  }
});

app.post('/api/chat-stream-sales', async (req, res) => {
    const { query } = req.body;
    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }
    try {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('Access-Control-Allow-Origin', '*');
      const sendEvent = (type, data) => {
        const event = { type, ...data };
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      };
      const documents = await getQueryResultsSales(query);
      // Filter out any docs that are missing document or pageContent
      const validDocuments = (documents || []).filter(doc => doc && doc.document && doc.document.pageContent);
      const sources = validDocuments.map(doc => ({ text: doc.document.pageContent, metadata: doc.document.metadata }));
      sendEvent('sources', { sources });
      await new Promise(resolve => setTimeout(resolve, 200));
      let textDocuments = "";
      validDocuments.forEach(doc => { textDocuments += doc.document.pageContent + " "; });
      const prompt = `Answer the following question based on the provided context. Provide a detailed, multi-paragraph answer with as much relevant information as possible.\nIf you cannot answer based on the context, say \"I cannot find relevant information for this query.\"\n\nQuestion: ${query}\n\nContext: ${textDocuments}`;
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
      const result = await model.generateContent(prompt);
      const response = result.response.text();
      let cleanResponse = response;
      const queryLower = query.toLowerCase().trim();
      const responseLower = response.toLowerCase().trim();
      if (responseLower.startsWith(queryLower)) {
        cleanResponse = response.substring(query.length).trim();
      }
      const sentences = cleanResponse.match(/[^.!?]+[.!?]+|\s*[.!?]+\s*|\s*$/g) || [];
      const chunks = sentences.length > 0 ? sentences : cleanResponse.match(/(.{1,20}(?:\s|$))/g) || [];
      for (const chunk of chunks) {
        if (chunk.trim() === '') continue;
        sendEvent('token', { content: chunk.trim() });
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      sendEvent('sources', { sources });
      await new Promise(resolve => setTimeout(resolve, 100));
      sendEvent('done', {});
      res.end();
    } catch (err) {
      console.error('Error in streaming chat API:', err);
      const errorEvent = { type: 'error', error: err.message };
      res.write(`data: ${JSON.stringify(errorEvent)}\n\n`);
      res.end();
    }
  });

  app.post('/api/chat-stream-procurement', async (req, res) => {
    const { query } = req.body;
    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }
    try {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('Access-Control-Allow-Origin', '*');
      const sendEvent = (type, data) => {
        const event = { type, ...data };
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      };
      const documents = await getQueryResultsProcurement(query);
      // Filter out any docs that are missing document or pageContent
      const validDocuments = (documents || []).filter(doc => doc && doc.document && doc.document.pageContent);
      const sources = validDocuments.map(doc => ({ text: doc.document.pageContent, metadata: doc.document.metadata }));
      sendEvent('sources', { sources });
      await new Promise(resolve => setTimeout(resolve, 200));
      let textDocuments = "";
      validDocuments.forEach(doc => { textDocuments += doc.document.pageContent + " "; });
      const prompt = `Answer the following question based on the provided context. Provide a detailed, multi-paragraph answer with as much relevant information as possible.\nIf you cannot answer based on the context, say \"I cannot find relevant information for this query.\"\n\nQuestion: ${query}\n\nContext: ${textDocuments}`;
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
      const result = await model.generateContent(prompt);
      const response = result.response.text();
      let cleanResponse = response;
      const queryLower = query.toLowerCase().trim();
      const responseLower = response.toLowerCase().trim();
      if (responseLower.startsWith(queryLower)) {
        cleanResponse = response.substring(query.length).trim();
      }
      const sentences = cleanResponse.match(/[^.!?]+[.!?]+|\s*[.!?]+\s*|\s*$/g) || [];
      const chunks = sentences.length > 0 ? sentences : cleanResponse.match(/(.{1,20}(?:\s|$))/g) || [];
      for (const chunk of chunks) {
        if (chunk.trim() === '') continue;
        sendEvent('token', { content: chunk.trim() });
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      sendEvent('sources', { sources });
      await new Promise(resolve => setTimeout(resolve, 100));
      sendEvent('done', {});
      res.end();
    } catch (err) {
      console.error('Error in streaming chat API:', err);
      const errorEvent = { type: 'error', error: err.message };
      res.write(`data: ${JSON.stringify(errorEvent)}\n\n`);
      res.end();
    }
  });

// 4. Knowledge Base List API
app.get('/api/knowledge-base-hr', async (req, res) => {
  const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
  try {
    await client.connect();
    const db = client.db("aira-hr");
    const collection = db.collection("test");
    const docs = await collection.aggregate([
      { $group: { _id: "$document.metadata.source", count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]).toArray();
    res.json({ pdfs: docs.map(d => ({ name: d._id, count: d.count })) });
  } catch (err) {
    console.error('Error fetching knowledge base:', err);
    res.status(500).json({ error: err.message });
  } finally {
    await client.close();
  }
});

app.get('/api/knowledge-base-sales', async (req, res) => {
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-sales");
      const collection = db.collection("test");
      const docs = await collection.aggregate([
        { $group: { _id: "$document.metadata.source", count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ]).toArray();
      res.json({ pdfs: docs.map(d => ({ name: d._id, count: d.count })) });
    } catch (err) {
      console.error('Error fetching knowledge base:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

  app.get('/api/knowledge-base-procurement', async (req, res) => {
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-procurement");
      const collection = db.collection("test");
      const docs = await collection.aggregate([
        { $group: { _id: "$document.metadata.source", count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ]).toArray();
      res.json({ pdfs: docs.map(d => ({ name: d._id, count: d.count })) });
    } catch (err) {
      console.error('Error fetching knowledge base:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

// --- NEW: Knowledge Base Detailed Summary API ---
app.get('/api/knowledge-base/summary-hr', async (req, res) => {
  const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
  try {
    await client.connect();
    const db = client.db("aira-hr");
    const collection = db.collection("test");
    // Get all docs grouped by source (original file name)
    const docs = await collection.aggregate([
      { $group: {
          _id: "$document.metadata.source",
          count: { $sum: 1 },
          pages: { $addToSet: "$document.metadata.page" }
        }
      },
      { $sort: { _id: 1 } }
    ]).toArray();
    // Get total chunks and total docs
    const totalChunks = docs.reduce((sum, d) => sum + d.count, 0);
    const totalDocs = docs.length;
    res.json({
      totalDocs,
      totalChunks,
      docs: docs.map(d => ({
        name: d._id,
        count: d.count,
        pages: d.pages ? d.pages.length : 0
      }))
    });
  } catch (err) {
    console.error('Error fetching knowledge base summary:', err);
    res.status(500).json({ error: err.message });
  } finally {
    await client.close();
  }
});

app.get('/api/knowledge-base/summary-sales', async (req, res) => {
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-sales");
      const collection = db.collection("test");
      // Get all docs grouped by source (original file name)
      const docs = await collection.aggregate([
        { $group: {
            _id: "$document.metadata.source",
            count: { $sum: 1 },
            pages: { $addToSet: "$document.metadata.page" }
          }
        },
        { $sort: { _id: 1 } }
      ]).toArray();
      // Get total chunks and total docs
      const totalChunks = docs.reduce((sum, d) => sum + d.count, 0);
      const totalDocs = docs.length;
      res.json({
        totalDocs,
        totalChunks,
        docs: docs.map(d => ({
          name: d._id,
          count: d.count,
          pages: d.pages ? d.pages.length : 0
        }))
      });
    } catch (err) {
      console.error('Error fetching knowledge base summary:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

  app.get('/api/knowledge-base/summary-procurement', async (req, res) => {
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-procurement");
      const collection = db.collection("test");
      // Get all docs grouped by source (original file name)
      const docs = await collection.aggregate([
        { $group: {
            _id: "$document.metadata.source",
            count: { $sum: 1 },
            pages: { $addToSet: "$document.metadata.page" }
          }
        },
        { $sort: { _id: 1 } }
      ]).toArray();
      // Get total chunks and total docs
      const totalChunks = docs.reduce((sum, d) => sum + d.count, 0);
      const totalDocs = docs.length;
      res.json({
        totalDocs,
        totalChunks,
        docs: docs.map(d => ({
          name: d._id,
          count: d.count,
          pages: d.pages ? d.pages.length : 0
        }))
      });
    } catch (err) {
      console.error('Error fetching knowledge base summary:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

// --- NEW: Delete Document from Knowledge Base API ---
app.delete('/api/knowledge-base-hr', async (req, res) => {
  const { name } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Document name is required' });
  }
  const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
  try {
    await client.connect();
    const db = client.db("aira-hr");
    const collection = db.collection("test");
    const result = await collection.deleteMany({ "document.metadata.source": name });
    res.json({ message: `Deleted ${result.deletedCount} chunks for document '${name}'` });
  } catch (err) {
    console.error('Error deleting document from knowledge base:', err);
    res.status(500).json({ error: err.message });
  } finally {
    await client.close();
  }
});

app.delete('/api/knowledge-base-sales', async (req, res) => {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Document name is required' });
    }
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-sales");
      const collection = db.collection("test");
      const result = await collection.deleteMany({ "document.metadata.source": name });
      res.json({ message: `Deleted ${result.deletedCount} chunks for document '${name}'` });
    } catch (err) {
      console.error('Error deleting document from knowledge base:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

  app.delete('/api/knowledge-base-procurement', async (req, res) => {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Document name is required' });
    }
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-procurement");
      const collection = db.collection("test");
      const result = await collection.deleteMany({ "document.metadata.source": name });
      res.json({ message: `Deleted ${result.deletedCount} chunks for document '${name}'` });
    } catch (err) {
      console.error('Error deleting document from knowledge base:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

// New endpoint to verify API keys
app.post('/api/verify-key-hr', async (req, res) => {
  const { apiKey } = req.body;
  
  if (!apiKey) {
    return res.status(400).json({ error: 'API key is required' });
  }
  
  const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
  try {
    await client.connect();
    const db = client.db("aira-hr");
    const collection = db.collection("apikeys");
    
    const result = await collection.findOne({ key: apiKey, active: true });
    
    if (result) {
      return res.json({ 
        valid: true, 
        message: 'API key verified successfully' 
      });
    } else {
      return res.status(401).json({ 
        valid: false, 
        message: 'Invalid API key' 
      });
    }
  } catch (err) {
    console.error('Error verifying API key:', err);
    res.status(500).json({ error: err.message });
  } finally {
    await client.close();
  }
});

app.post('/api/verify-key-sales', async (req, res) => {
    const { apiKey } = req.body;
    
    if (!apiKey) {
      return res.status(400).json({ error: 'API key is required' });
    }
    
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-sales");
      const collection = db.collection("apikeys");
      
      const result = await collection.findOne({ key: apiKey, active: true });
      
      if (result) {
        return res.json({ 
          valid: true, 
          message: 'API key verified successfully' 
        });
      } else {
        return res.status(401).json({ 
          valid: false, 
          message: 'Invalid API key' 
        });
      }
    } catch (err) {
      console.error('Error verifying API key:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

  app.post('/api/verify-key-procurement', async (req, res) => {
    const { apiKey } = req.body;
    
    if (!apiKey) {
      return res.status(400).json({ error: 'API key is required' });
    }
    
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-procurement");
      const collection = db.collection("apikeys");
      
      const result = await collection.findOne({ key: apiKey, active: true });
      
      if (result) {
        return res.json({ 
          valid: true, 
          message: 'API key verified successfully' 
        });
      } else {
        return res.status(401).json({ 
          valid: false, 
          message: 'Invalid API key' 
        });
      }
    } catch (err) {
      console.error('Error verifying API key:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

// Simple test endpoint

app.get('/api/test', (req, res) => {
    res.json({ message: 'RAG backend API is working!' });
  });

app.get('/api/test-hr', (req, res) => {
  res.json({ message: 'RAG backend API is working!' });
});

app.get('/api/test-sales', (req, res) => {
    res.json({ message: 'RAG backend API is working!' });
  });

  app.get('/api/test-procurement', (req, res) => {
    res.json({ message: 'RAG backend API is working!' });
  });

// --- NEW: LLM-Generated Knowledge Base Summary API ---
// app.get('/api/knowledge-base/llm-summary', async (req, res) => {
//   const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
//   try {
//     await client.connect();
//     const db = client.db("langchain_db");
//     const collection = db.collection("test");
//     // Aggregate all document content (limit to 20,000 chars for LLM input)
//     const docs = await collection.find({}).toArray();
//     let allText = docs.map(d => d.document?.pageContent || "").join("\n");
//     if (allText.length > 20000) allText = allText.slice(0, 20000);
//     const prompt = `Summarize the following knowledge base in detail for a user.\n\n${allText}`;
//     const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
//     const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
//     const result = await model.generateContent(prompt);
//     const summary = result.response.text();
//     res.json({ summary });
//   } catch (err) {
//     console.error('Error generating LLM summary:', err);
//     res.status(500).json({ error: err.message });
//   } finally {
//     await client.close();
//   }
// });

// --- NEW: LLM-Generated Knowledge Base Summary for ALL documents ---
app.get('/api/knowledge-base/llm-summary-hr', async (req, res) => {
  const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
  try {
    await client.connect();
    const db = client.db("aira-hr");
    const collection = db.collection("test");
    // Aggregate all document content (limit to 20,000 chars for LLM input)
    const docs = await collection.find({}).toArray();
    let allText = docs.map(d => d.document?.pageContent || "").join("\n");
    if (allText.length > 20000) allText = allText.slice(0, 20000);
    const prompt = `Summarize the following knowledge base in detail for a user.\n\n${allText}`;
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
    const result = await model.generateContent(prompt);
    const summary = result.response.text();
    res.json({ summary });
  } catch (err) {
    console.error('Error generating LLM summary:', err);
    res.status(500).json({ error: err.message });
  } finally {
    await client.close();
  }
});

app.get('/api/knowledge-base/llm-summary-sales', async (req, res) => {
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-sales");
      const collection = db.collection("test");
      // Aggregate all document content (limit to 20,000 chars for LLM input)
      const docs = await collection.find({}).toArray();
      let allText = docs.map(d => d.document?.pageContent || "").join("\n");
      if (allText.length > 20000) allText = allText.slice(0, 20000);
      const prompt = `Summarize the following knowledge base in detail for a user.\n\n${allText}`;
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
      const result = await model.generateContent(prompt);
      const summary = result.response.text();
      res.json({ summary });
    } catch (err) {
      console.error('Error generating LLM summary:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

  app.get('/api/knowledge-base/llm-summary-procurement', async (req, res) => {
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-procurement");
      const collection = db.collection("test");
      // Aggregate all document content (limit to 20,000 chars for LLM input)
      const docs = await collection.find({}).toArray();
      let allText = docs.map(d => d.document?.pageContent || "").join("\n");
      if (allText.length > 20000) allText = allText.slice(0, 20000);
      const prompt = `Summarize the following knowledge base in detail for a user.\n\n${allText}`;
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
      const result = await model.generateContent(prompt);
      const summary = result.response.text();
      res.json({ summary });
    } catch (err) {
      console.error('Error generating LLM summary:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

// --- NEW: LLM-Generated Knowledge Base Summary for a SINGLE PDF ---
app.post('/api/knowledge-base/llm-summary-single-hr', async (req, res) => {
  const { name } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Document name is required' });
  }
  const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
  try {
    await client.connect();
    const db = client.db("aira-hr");
    const collection = db.collection("test");
    // Find all chunks for the given file name
    const docs = await collection.find({ "document.metadata.source": name }).toArray();
    let allText = docs.map(d => d.document?.pageContent || "").join("\n");
    if (allText.length > 20000) allText = allText.slice(0, 20000);
    const prompt = `Summarize the following PDF in detail for a user.\n\n${allText}`;
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
    const result = await model.generateContent(prompt);
    const summary = result.response.text();
    res.json({ summary });
  } catch (err) {
    console.error('Error generating LLM summary for single PDF:', err);
    res.status(500).json({ error: err.message });
  } finally {
    await client.close();
  }
});

app.post('/api/knowledge-base/llm-summary-single-sales', async (req, res) => {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Document name is required' });
    }
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-sales");
      const collection = db.collection("test");
      // Find all chunks for the given file name
      const docs = await collection.find({ "document.metadata.source": name }).toArray();
      let allText = docs.map(d => d.document?.pageContent || "").join("\n");
      if (allText.length > 20000) allText = allText.slice(0, 20000);
      const prompt = `Summarize the following PDF in detail for a user.\n\n${allText}`;
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
      const result = await model.generateContent(prompt);
      const summary = result.response.text();
      res.json({ summary });
    } catch (err) {
      console.error('Error generating LLM summary for single PDF:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

  app.post('/api/knowledge-base/llm-summary-single-procurement', async (req, res) => {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Document name is required' });
    }
    const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
    try {
      await client.connect();
      const db = client.db("aira-procurement");
      const collection = db.collection("test");
      // Find all chunks for the given file name
      const docs = await collection.find({ "document.metadata.source": name }).toArray();
      let allText = docs.map(d => d.document?.pageContent || "").join("\n");
      if (allText.length > 20000) allText = allText.slice(0, 20000);
      const prompt = `Summarize the following PDF in detail for a user.\n\n${allText}`;
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });
      const result = await model.generateContent(prompt);
      const summary = result.response.text();
      res.json({ summary });
    } catch (err) {
      console.error('Error generating LLM summary for single PDF:', err);
      res.status(500).json({ error: err.message });
    } finally {
      await client.close();
    }
  });

// Seed API keys when server starts
app.listen(PORT, async () => {
  console.log(`RAG backend running on port ${PORT}`);
//    await seedApiKeysHR();
//    await seedApiKeysSales();
//    await seedApiKeysProcurement();
}); 