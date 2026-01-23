import * as React from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface AnsweredQuestion {
  index: number;
  excerpt: string;
}

interface UseVoiceRecordingProps {
  questions: string[];
}

interface UseVoiceRecordingReturn {
  isRecording: boolean;
  isProcessing: boolean;
  transcript: string;
  answeredQuestions: Map<number, string>;
  recordingDuration: number;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
}

export function useVoiceRecording({ 
  questions, 
}: UseVoiceRecordingProps): UseVoiceRecordingReturn {
  const [isRecording, setIsRecording] = React.useState(false);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [transcript, setTranscript] = React.useState('');
  const [answeredQuestions, setAnsweredQuestions] = React.useState<Map<number, string>>(new Map());
  const [recordingDuration, setRecordingDuration] = React.useState(0);

  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const timerRef = React.useRef<number | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);

  const transcribeAudio = React.useCallback(async (audioBlob: Blob): Promise<string> => {
    const formData = new FormData();
    formData.append('audio', audioBlob, 'audio.webm');

    const { data: { session } } = await supabase.auth.getSession();
    
    const response = await fetch(
      `https://jcfjsvbdugtabrvrbvgk.supabase.co/functions/v1/groq-transcribe`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session?.access_token || ''}`,
        },
        body: formData,
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Transcription failed');
    }

    const result = await response.json();
    return result.text || '';
  }, []);

  const analyzeAnswers = React.useCallback(async (fullTranscript: string): Promise<AnsweredQuestion[]> => {
    if (!fullTranscript.trim() || questions.length === 0) return [];

    const { data: { session } } = await supabase.auth.getSession();
    
    const response = await fetch(
      `https://jcfjsvbdugtabrvrbvgk.supabase.co/functions/v1/groq-analyze-answers`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session?.access_token || ''}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transcript: fullTranscript,
          questions,
          previouslyAnswered: [],
        }),
      }
    );

    if (!response.ok) {
      console.error('Analysis failed:', response.status);
      return [];
    }

    const result = await response.json();
    return result.answered || [];
  }, [questions]);

  const startRecording = React.useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000,
        } 
      });
      
      streamRef.current = stream;

      // Check for supported MIME types
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;

      // Reset state
      setTranscript('');
      setAnsweredQuestions(new Map());
      setRecordingDuration(0);
      audioChunksRef.current = [];

      // Collect audio chunks (don't process yet)
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        toast.error('Recording error occurred');
      };

      // Start recording - collect data every second
      mediaRecorder.start(1000);
      setIsRecording(true);

      // Start duration timer
      timerRef.current = window.setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);

      toast.success('Recording started');
    } catch (error) {
      console.error('Failed to start recording:', error);
      toast.error('Failed to access microphone. Please check permissions.');
    }
  }, []);

  const stopRecording = React.useCallback(async () => {
    return new Promise<void>((resolve) => {
      if (!mediaRecorderRef.current) {
        resolve();
        return;
      }

      const mediaRecorder = mediaRecorderRef.current;

      mediaRecorder.onstop = async () => {
        // Stop the stream
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
          streamRef.current = null;
        }

        // Stop the timer
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }

        setIsRecording(false);
        setIsProcessing(true);

        try {
          // Combine all audio chunks into one blob
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          console.log('Combined audio size:', audioBlob.size);

          // Transcribe the full recording
          const fullTranscript = await transcribeAudio(audioBlob);
          console.log('Full transcript:', fullTranscript);
          setTranscript(fullTranscript);

          // Analyze for answered questions
          const answered = await analyzeAnswers(fullTranscript);
          console.log('Answered questions:', answered);

          // Update state with results
          const answeredMap = new Map<number, string>();
          answered.forEach(({ index, excerpt }) => {
            answeredMap.set(index, excerpt);
          });
          setAnsweredQuestions(answeredMap);

          toast.success(`Processing complete - ${answered.length} of ${questions.length} questions answered`);
        } catch (error) {
          console.error('Processing error:', error);
          toast.error('Failed to process recording');
        } finally {
          setIsProcessing(false);
          mediaRecorderRef.current = null;
          resolve();
        }
      };

      // Stop recording - this triggers onstop
      if (mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
      } else {
        resolve();
      }
    });
  }, [transcribeAudio, analyzeAnswers, questions.length]);

  return {
    isRecording,
    isProcessing,
    transcript,
    answeredQuestions,
    recordingDuration,
    startRecording,
    stopRecording,
  };
}