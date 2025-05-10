import OpenAI from 'openai';

// IMPORTANT: You need to provide your OpenAI API key in one of these ways:
// 1. Create a .env file with OPENAI_API_KEY=your_api_key
// 2. Set it as an environment variable before running: export OPENAI_API_KEY=your_api_key (Unix/Mac) or set OPENAI_API_KEY=your_api_key (Windows)
// 3. Or replace the process.env.OPENAI_API_KEY below with your actual API key (not recommended for production)

// Setup OpenAI configuration
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || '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' // Replace 'YOUR_OPENAI_API_KEY' with your actual API key
});

// Function to get the embeddings using the OpenAI API
export async function getEmbedding(text) {
    try {
        const results = await openai.embeddings.create({
            model: "text-embedding-3-small",
            input: text,
            encoding_format: "float",
        });
        return results.data[0].embedding;
    } catch (error) {
        console.error("Error generating embedding:", error.message);
        throw error;
    }
}

// Comment out this example for production use
/*
const text = "Hello, world!";
const embedding = await getEmbedding(text);
console.log(embedding);
*/

