import * as React from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface AnsweredQuestion {
  index: number;
  excerpt: string;
}

interface UseVoiceRecordingProps {
  questions: string[];
  onQuestionAnswered?: (index: number, excerpt: string) => void;
}

interface UseVoiceRecordingReturn {
  isRecording: boolean;
  transcript: string;
  answeredQuestions: Map<number, string>;
  recordingDuration: number;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  isProcessing: boolean;
}

export function useVoiceRecording({ 
  questions, 
  onQuestionAnswered 
}: UseVoiceRecordingProps): UseVoiceRecordingReturn {
  const [isRecording, setIsRecording] = React.useState(false);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [transcript, setTranscript] = React.useState('');
  const [answeredQuestions, setAnsweredQuestions] = React.useState<Map<number, string>>(new Map());
  const [recordingDuration, setRecordingDuration] = React.useState(0);

  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const timerRef = React.useRef<number | null>(null);
  const transcriptRef = React.useRef('');
  const answeredRef = React.useRef<number[]>([]);

  const transcribeAudio = React.useCallback(async (audioBlob: Blob): Promise<string> => {
    try {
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
    } catch (error) {
      console.error('Transcription error:', error);
      return '';
    }
  }, []);

  const analyzeAnswers = React.useCallback(async (currentTranscript: string) => {
    if (!currentTranscript.trim() || questions.length === 0) return;

    try {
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
            transcript: currentTranscript,
            questions,
            previouslyAnswered: answeredRef.current,
          }),
        }
      );

      if (!response.ok) {
        console.error('Analysis failed:', response.status);
        return;
      }

      const result = await response.json();
      const newlyAnswered: AnsweredQuestion[] = result.answered || [];

      if (newlyAnswered.length > 0) {
        setAnsweredQuestions(prev => {
          const updated = new Map(prev);
          newlyAnswered.forEach(({ index, excerpt }) => {
            if (!updated.has(index)) {
              updated.set(index, excerpt);
              answeredRef.current.push(index);
              onQuestionAnswered?.(index, excerpt);
            }
          });
          return updated;
        });
      }
    } catch (error) {
      console.error('Analysis error:', error);
    }
  }, [questions, onQuestionAnswered]);

  const stopRecordingInternal = React.useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    setIsRecording(false);
    mediaRecorderRef.current = null;
  }, []);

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
      transcriptRef.current = '';
      answeredRef.current = [];

      mediaRecorder.ondataavailable = async (event) => {
        if (event.data.size > 0) {
          setIsProcessing(true);
          const text = await transcribeAudio(event.data);
          if (text) {
            transcriptRef.current += ' ' + text;
            setTranscript(transcriptRef.current.trim());
            await analyzeAnswers(transcriptRef.current);
          }
          setIsProcessing(false);
        }
      };

      mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        toast.error('Recording error occurred');
        stopRecordingInternal();
      };

      // Start recording with 3-second chunks
      mediaRecorder.start(3000);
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
  }, [transcribeAudio, analyzeAnswers, stopRecordingInternal]);

  return {
    isRecording,
    transcript,
    answeredQuestions,
    recordingDuration,
    startRecording,
    stopRecording: stopRecordingInternal,
    isProcessing,
  };
}
