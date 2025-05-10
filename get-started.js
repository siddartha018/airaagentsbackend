import { formatDocumentsAsString } from "langchain/util/document";
import { MongoClient } from "mongodb";
import { MongoDBAtlasVectorSearch } from "@langchain/mongodb";
import { OpenAIEmbeddings, ChatOpenAI } from "@langchain/openai";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { PromptTemplate } from "@langchain/core/prompts";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { RunnableSequence, RunnablePassthrough } from "@langchain/core/runnables";
import { StringOutputParser } from "@langchain/core/output_parsers";
import * as fs from 'fs';

process.env.OPENAI_API_KEY = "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";
process.env.ATLAS_CONNECTION_STRING = "mongodb+srv://siddu:siddu2367@cluster0.oc6ng9k.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0";
const client = new MongoClient(process.env.ATLAS_CONNECTION_STRING);

async function run() {
    try {
      // Configure your Atlas collection
      const database = client.db("aira-procurement");
      const collection = database.collection("test");
      const dbConfig = {  
        collection: collection,
        indexName: "vector_index", // The name of the Atlas search index to use.
        textKey: "text", // Field name for the raw text content. Defaults to "text".
        embeddingKey: "embedding", // Field name for the vector embeddings. Defaults to "embedding".
      };
      
      // Ensure that the collection is empty
      const count = await collection.countDocuments();
      if (count > 0) {
        await collection.deleteMany({});
      }
  
      // Save online PDF as a file
      const rawData = await fetch("https://investors.mongodb.com/node/12236/pdf");
      const contentType = rawData.headers.get("content-type");
      if (!contentType || !contentType.includes("pdf")) {
        const text = await rawData.text();
        throw new Error("Downloaded file is not a PDF. Content-Type: " + contentType + "\\nSnippet: " + text.slice(0, 200));
      }
      const pdfBuffer = await rawData.arrayBuffer();
      const pdfData = Buffer.from(pdfBuffer);
      fs.writeFileSync("atlas_best_practices.pdf", pdfData);
  
      // Load and split the sample data
      const loader = new PDFLoader(`atlas_best_practices.pdf`);
      const data = await loader.load();
      const textSplitter = new RecursiveCharacterTextSplitter({
        chunkSize: 200,
        chunkOverlap: 20,
      });
      const docs = await textSplitter.splitDocuments(data);
  
      // Ensure index does not already exist, then create your Atlas Vector Search index
      const indexes = await collection.listSearchIndexes("vector_index").toArray();
      if(indexes.length === 0){
         // Define your Atlas Vector Search Index
         const index = {
            name: "vector_index",
            type: "vectorSearch",
            definition: {
               "fields": [
                  {
                     "type": "vector",
                     "numDimensions": 1536,
                     "path": "embedding",
                     "similarity": "cosine"
                  },
                  {
                     "type": "filter",
                     "path": "loc.pageNumber"
                  }
               ]
            }
         }
         // Run the helper method
         const result = await collection.createSearchIndex(index);
         console.log(result);
         // Wait for Atlas to sync index
         console.log("Waiting for initial sync...");
         await new Promise(resolve => setTimeout(() => {
            resolve();
         }, 10000));
      }
  
      // Instantiate Atlas as a vector store
      const vectorStore = await MongoDBAtlasVectorSearch.fromDocuments(docs, new OpenAIEmbeddings(), dbConfig);

      // Basic semantic search
      const basicOutput = await vectorStore.similaritySearch("MongoDB AI");
      const basicResults = basicOutput.map(results => ({
        pageContent: results.pageContent,
        pageNumber: results.metadata.loc.pageNumber,
      }));
      console.log("Semantic Search Results:");
      console.log(basicResults);

      // Implement RAG to answer questions on your data
      const retriever = vectorStore.asRetriever();
      const prompt =
        PromptTemplate.fromTemplate(`Answer the question based on the following context:
        {context}

        Question: {question}`);
      const model = new ChatOpenAI({});
      const chain = RunnableSequence.from([
        {
          context: retriever.pipe(formatDocumentsAsString),
          question: new RunnablePassthrough(),
        },
        prompt,
        model,
        new StringOutputParser(),
      ]);

      // Prompt the LLM
      const question = "How can I secure my MongoDB Atlas cluster?";
      const answer = await chain.invoke(question);
      console.log("Question: " + question);
      console.log("Answer: " + answer);

      // Return source documents
      const retrievedResults = await retriever.getRelevantDocuments(question);
      const documents = retrievedResults.map(documents => ({
        pageContent: documents.pageContent,
        pageNumber: documents.metadata.loc.pageNumber,
      }));
      console.log("\nSource documents:\n" + JSON.stringify(documents, 1, 2));
      
    } finally {
      // Ensure that the client will close when you finish/error
      await client.close();
    }
  }
  run().catch(console.dir);
  