import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { initSentry, reportError } from "../_shared/sentry.ts";

initSentry("mackinac");

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface AnalyzeRequest {
  transcript: string;
  questions: string[];
  previouslyAnswered: number[];
}

interface AnsweredQuestion {
  index: number;
  excerpt: string;
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const GROQ_API_KEY = Deno.env.get('GROQ_API_KEY');
    if (!GROQ_API_KEY) {
      throw new Error('GROQ_API_KEY not configured');
    }

    const { transcript, questions, previouslyAnswered = [] }: AnalyzeRequest = await req.json();

    if (!transcript || !questions || questions.length === 0) {
      return new Response(
        JSON.stringify({ answered: [] }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Filter out already answered questions for the prompt
    const unansweredQuestions = questions
      .map((q, i) => ({ question: q, index: i }))
      .filter(({ index }) => !previouslyAnswered.includes(index));

    if (unansweredQuestions.length === 0) {
      return new Response(
        JSON.stringify({ answered: [] }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const questionsText = unansweredQuestions
      .map(({ question, index }) => `${index}: ${question}`)
      .join('\n');

    console.log('Analyzing transcript for questions...');
    console.log('Transcript length:', transcript.length);
    console.log('Questions to check:', unansweredQuestions.length);

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        messages: [
          {
            role: 'system',
            content: `You are analyzing a gift officer's meeting debrief transcript to identify which questions have been meaningfully answered.

Your task:
1. Read the transcript carefully
2. For each question, determine if it has been addressed in the transcript
3. Only mark a question as answered if there is clear, relevant content addressing it
4. Extract a short excerpt (1-2 sentences max) that demonstrates the answer

Return ONLY valid JSON in this exact format:
{
  "answered": [
    { "index": 0, "excerpt": "relevant quote from transcript" }
  ]
}

Rules:
- Only include questions that are clearly answered
- Excerpts should be brief but capture the key answer
- If nothing addresses a question, do not include it
- Return empty array if no questions are answered: { "answered": [] }`
          },
          {
            role: 'user',
            content: `Questions to check:\n${questionsText}\n\nTranscript:\n${transcript}`
          }
        ],
        temperature: 0.2,
        max_tokens: 1000,
        response_format: { type: 'json_object' }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Groq API error:', response.status, errorText);
      throw new Error(`Groq API error: ${response.status}`);
    }

    const result = await response.json();
    console.log('Analysis result:', result);

    const content = result.choices?.[0]?.message?.content;
    if (!content) {
      return new Response(
        JSON.stringify({ answered: [] }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let parsed: { answered: AnsweredQuestion[] };
    try {
      parsed = JSON.parse(content);
    } catch {
      console.error('Failed to parse AI response:', content);
      parsed = { answered: [] };
    }

    // Validate the response structure
    const validAnswered = (parsed.answered || []).filter(
      (a): a is AnsweredQuestion => 
        typeof a.index === 'number' && 
        typeof a.excerpt === 'string' &&
        !previouslyAnswered.includes(a.index)
    );

    console.log('Valid answered questions:', validAnswered.length);

    return new Response(
      JSON.stringify({ answered: validAnswered }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in groq-analyze-answers:', error);
    await reportError(error);
    return new Response(
      JSON.stringify({ error: error.message, answered: [] }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});
