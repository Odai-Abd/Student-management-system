module.exports = {};
const OpenAI = require("openai");

function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is missing in environment variables");
  }

  return new OpenAI({
    apiKey,
    baseURL: process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1",
  });
}

function getGroqModel() {
  return process.env.GROQ_MODEL || "openai/gpt-oss-120b";
}

module.exports = { getGroqClient, getGroqModel };