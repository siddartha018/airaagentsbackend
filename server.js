import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { MongoClient } from 'mongodb';
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { getEmbedding } from './get-embeddings.js';
import { getQueryResults } from './retrieve-documents.js';
import { HfInference } from '@huggingface/inference';
import cors from 'cors';
import 'dotenv/config';

const app = express();
const upload = multer({ dest: 'uploads/' });
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Check for required environment variables
if (!process.env.OPENAI_API_KEY) {
  console.warn('WARNING: OPENAI_API_KEY environment variable is not set.');
  console.warn('You need to set this for embedding generation to work properly.');
  console.warn('Create a .env file with OPENAI_API_KEY=your_api_key or set it in your environment.');
}

if (!process.env.ATLAS_CONNECTION_STRING) {
  console.warn('WARNING: ATLAS_CONNECTION_STRING environment variable is not set.');
  console.warn('You need to set this for MongoDB operations to work properly.');
}

if (!process.env.HUGGING_FACE_ACCESS_TOKEN) {
  console.warn('WARNING: HUGGING_FACE_ACCESS_TOKEN environment variable is not set.');
  console.warn('You need to set this for LLM response generation to work properly.');
}

// 1. PDF Upload & Ingest
app.post('/api/ingest', upload.single('pdf'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No PDF file uploaded' });
  }
  
  const filePath = req.file.path;
  const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);

  try {
    const loader = new PDFLoader(filePath);
    const data = await loader.load();

    const textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 400,
      chunkOverlap: 20,
    });
    const docs = await textSplitter.splitDocuments(data);

    await client.connect();
    const db = client.db("rag_db");
    const collection = db.collection("test");

    const insertDocuments = [];
    await Promise.all(docs.map(async doc => {
      const embedding = await getEmbedding(doc.pageContent);
      insertDocuments.push({ document: doc, embedding });
    }));

    await collection.insertMany(insertDocuments, { ordered: false });
    res.json({ message: 'PDF ingested and chunked successfully', chunks: docs.length });
  } catch (err) {
    console.error('Error processing PDF:', err);
    res.status(500).json({ error: err.message });
  } finally {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath); // Clean up uploaded file
    }
    await client.close();
  }
});

// 2. Create Vector Index
app.post('/api/create-index', async (req, res) => {
  const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
  try {
    await client.connect();
    const db = client.db("rag_db");
    const collection = db.collection("test");
    const index = {
      name: "vector_index",
      type: "vectorSearch",
      definition: {
        fields: [
          {
            type: "vector",
            numDimensions: 1536,
            path: "embedding",
            similarity: "cosine"
          }
        ]
      }
    };
    const result = await collection.createSearchIndex(index);
    res.json({ message: 'Vector index created', result });
  } catch (err) {
    console.error('Error creating vector index:', err);
    res.status(500).json({ error: err.message });
  } finally {
    await client.close();
  }
});

// 3. Query & Retrieve Documents
app.post('/api/query', async (req, res) => {
  const { query } = req.body;
  if (!query) {
    return res.status(400).json({ error: 'Query is required' });
  }
  
  try {
    const docs = await getQueryResults(query);
    res.json({ documents: docs });
  } catch (err) {
    console.error('Error querying documents:', err);
    res.status(500).json({ error: err.message });
  }
});

// 4. Generate LLM Response
app.post('/api/generate-response', async (req, res) => {
  const { question, query } = req.body;
  if (!question || !query) {
    return res.status(400).json({ error: 'Both question and query are required' });
  }
  
  try {
    const documents = await getQueryResults(query);
    let textDocuments = "";
    documents.forEach(doc => {
      textDocuments += doc.document.pageContent;
    });

    const prompt = `Answer the following question based on the given context.
      Question: {${question}}
      Context: {${textDocuments}}
    `;

    const hf = new HfInference(process.env.HUGGING_FACE_ACCESS_TOKEN);
    const llm = hf.endpoint(
      "https://api-inference.huggingface.co/models/mistralai/Mistral-7B-Instruct-v0.3"
    );

    const output = await llm.chatCompletion({
      model: "mistralai/Mistral-7B-Instruct-v0.2",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 150,
    });

    res.json({ response: output.choices[0].message.content });
  } catch (err) {
    console.error('Error generating response:', err);
    res.status(500).json({ error: err.message });
  }
});

// 5. Combined Search & Response (ChatGPT-like experience)
app.post('/api/chat', async (req, res) => {
  const { query } = req.body;
  if (!query) {
    return res.status(400).json({ error: 'Query is required' });
  }
  
  try {
    // 1. Retrieve relevant documents
    const documents = await getQueryResults(query);
    
    // Extract text from documents for LLM context
    let textDocuments = "";
    documents.forEach(doc => {
      textDocuments += doc.document.pageContent + " ";
    });

    // 2. Create prompt with retrieved documents as context
    const prompt = `Answer the following question based on the provided context. 
      If you cannot answer based on the context, say "I cannot find relevant information for this query."
      
      Question: ${query}
      
      Context: ${textDocuments}
    `;

    // 3. Generate LLM response
    const hf = new HfInference(process.env.HUGGING_FACE_ACCESS_TOKEN);
    const llm = hf.endpoint(
      "https://api-inference.huggingface.co/models/mistralai/Mistral-7B-Instruct-v0.3"
    );

    const output = await llm.chatCompletion({
      model: "mistralai/Mistral-7B-Instruct-v0.2",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 300,
    });

    // 4. Return both the AI response and source documents
    res.json({ 
      response: output.choices[0].message.content,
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

// 6. Streaming Chat Response
app.post('/api/chat-stream', async (req, res) => {
  const { query } = req.body;
  if (!query) {
    return res.status(400).json({ error: 'Query is required' });
  }
  
  try {
    // Set headers for streaming
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    
    // Helper function to send SSE events
    const sendEvent = (type, data) => {
      const event = {
        type,
        ...data
      };
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    
    // 1. Retrieve relevant documents
    console.log("Retrieving documents for query:", query);
    const documents = await getQueryResults(query);
    console.log(`Retrieved ${documents.length} documents`);
    
    // Format sources
    const sources = documents.map(doc => ({
      text: doc.document.pageContent,
      metadata: doc.document.metadata
    }));
    
    // Send sources as a separate event
    console.log("Sending sources to client");
    sendEvent('sources', { sources });
    
    // Small delay to ensure sources are processed before tokens start coming
    await new Promise(resolve => setTimeout(resolve, 200));
    
    // Extract text from documents for LLM context
    let textDocuments = "";
    documents.forEach(doc => {
      textDocuments += doc.document.pageContent + " ";
    });

    // 2. Create prompt with retrieved documents as context
    const prompt = `Answer the following question based on the provided context. 
      If you cannot answer based on the context, say "I cannot find relevant information for this query."
      
      Question: ${query}
      
      Context: ${textDocuments}
    `;

    // 3. Generate LLM response
    console.log("Generating LLM response");
    const hf = new HfInference(process.env.HUGGING_FACE_ACCESS_TOKEN);
    const llm = hf.endpoint(
      "https://api-inference.huggingface.co/models/mistralai/Mistral-7B-Instruct-v0.3"
    );

    // For Hugging Face models that don't support native streaming,
    // we'll simulate it by sending partial responses
    const output = await llm.chatCompletion({
      model: "mistralai/Mistral-7B-Instruct-v0.2",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 3000,
    });

    const response = output.choices[0].message.content;
    console.log("Generated response:", response.substring(0, 100) + "...");
    
    // Filter out any repeated query text from the beginning of the response
    let cleanResponse = response;
    const queryLower = query.toLowerCase().trim();
    const responseLower = response.toLowerCase().trim();
    
    if (responseLower.startsWith(queryLower)) {
      cleanResponse = response.substring(query.length).trim();
      console.log("Removed query from start of response");
    }
    
    // Simulate streaming by sending smaller chunks - use sentences or meaningful breaks
    // This approach better preserves text meaning and avoids mid-word breaks
    const sentences = cleanResponse.match(/[^.!?]+[.!?]+|\s*[.!?]+\s*|\s*$/g) || [];
    console.log(`Streaming response in ${sentences.length} sentences`);
    
    // If no sentence breaks, fallback to smaller chunks
    const chunks = sentences.length > 0 ? 
      sentences : 
      cleanResponse.match(/(.{1,20}(?:\s|$))/g) || [];
    
    for (const chunk of chunks) {
      if (chunk.trim() === '') continue;
      
      // Send each chunk as a token event
      sendEvent('token', { content: chunk.trim() });
      
      // Add small delay to simulate streaming
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    
    // Send sources again to ensure they're available at the end
    console.log("Sending sources again at the end");
    sendEvent('sources', { sources });
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Send end of stream
    console.log("Sending done event");
    sendEvent('done', {});
    res.end();
    
  } catch (err) {
    console.error('Error in streaming chat API:', err);
    const errorEvent = {
      type: 'error',
      error: err.message
    };
    res.write(`data: ${JSON.stringify(errorEvent)}\n\n`);
    res.end();
  }
});

// 7. Knowledge Base List API
app.get('/api/knowledge-base', async (req, res) => {
  const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);
  try {
    await client.connect();
    const db = client.db("rag_db");
    const collection = db.collection("test");
    // Aggregate unique PDF names or identifiers from metadata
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

// Simple test endpoint
app.get('/api/test', (req, res) => {
  res.json({ message: 'RAG backend API is working!' });
});

app.listen(PORT, () => {
  console.log(`RAG backend running on port ${PORT}`);
});