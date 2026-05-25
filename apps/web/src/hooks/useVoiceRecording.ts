import { useState, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface AnsweredQuestion {
  index: number;
  excerpt: string;
}

interface UseVoiceRecordingProps {
  questions: string[];
  initialTranscript?: string;
  initialAnsweredQuestions?: Map<number, string>;
  initialRecordingDuration?: number;
}

interface UseVoiceRecordingReturn {
  isRecording: boolean;
  isProcessing: boolean;
  transcript: string;
  answeredQuestions: Map<number, string>;
  recordingDuration: number;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
  addSingleQuestionAnswer: (questionIndex: number) => Promise<void>;
}

export function useVoiceRecording({ 
  questions,
  initialTranscript = '',
  initialAnsweredQuestions,
  initialRecordingDuration = 0,
}: UseVoiceRecordingProps): UseVoiceRecordingReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState(initialTranscript);
  const [answeredQuestions, setAnsweredQuestions] = useState<Map<number, string>>(
    initialAnsweredQuestions ?? new Map()
  );
  const [recordingDuration, setRecordingDuration] = useState(initialRecordingDuration);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const transcriptRef = useRef<string>('');
  const previouslyAnsweredRef = useRef<number[]>([]);
  const isProcessingChunkRef = useRef<boolean>(false);
  
  // For single question recording
  const singleQuestionRecorderRef = useRef<MediaRecorder | null>(null);
  const singleQuestionStreamRef = useRef<MediaStream | null>(null);
  const singleQuestionChunksRef = useRef<Blob[]>([]);

  const transcribeAudio = useCallback(async (audioBlob: Blob): Promise<string> => {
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

  const analyzeAnswers = useCallback(async (
    fullTranscript: string, 
    previouslyAnswered: number[] = []
  ): Promise<AnsweredQuestion[]> => {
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
          previouslyAnswered,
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

  const processAudioChunk = useCallback(async () => {
    if (isProcessingChunkRef.current || audioChunksRef.current.length === 0) return;
    
    isProcessingChunkRef.current = true;
    
    try {
      const fullBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      
      if (fullBlob.size < 1000) {
        isProcessingChunkRef.current = false;
        return;
      }

      const fullTranscript = await transcribeAudio(fullBlob);
      transcriptRef.current = fullTranscript;
      setTranscript(fullTranscript);

      const newlyAnswered = await analyzeAnswers(fullTranscript, previouslyAnsweredRef.current);

      if (newlyAnswered.length > 0) {
        setAnsweredQuestions(prev => {
          const updated = new Map(prev);
          newlyAnswered.forEach(({ index, excerpt }) => {
            if (!previouslyAnsweredRef.current.includes(index)) {
              previouslyAnsweredRef.current.push(index);
              updated.set(index, excerpt);
            }
          });
          return updated;
        });
      }
    } catch (error) {
      console.error('Chunk processing error:', error);
    } finally {
      isProcessingChunkRef.current = false;
    }
  }, [transcribeAudio, analyzeAnswers]);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000,
        } 
      });
      
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;

      setTranscript('');
      setAnsweredQuestions(new Map());
      setRecordingDuration(0);
      audioChunksRef.current = [];
      transcriptRef.current = '';
      previouslyAnsweredRef.current = [];
      isProcessingChunkRef.current = false;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
          processAudioChunk();
        }
      };

      mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        toast.error('Recording error occurred');
      };

      mediaRecorder.start(3000);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);

      toast.success('Recording started');
    } catch (error) {
      console.error('Failed to start recording:', error);
      toast.error('Failed to access microphone. Please check permissions.');
    }
  }, [processAudioChunk]);

  const stopRecording = useCallback(async () => {
    return new Promise<void>((resolve) => {
      if (!mediaRecorderRef.current) {
        resolve();
        return;
      }

      const mediaRecorder = mediaRecorderRef.current;

      mediaRecorder.onstop = async () => {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
          streamRef.current = null;
        }

        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }

        setIsRecording(false);
        setIsProcessing(true);

        try {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          
          if (audioBlob.size > 0) {
            const fullTranscript = await transcribeAudio(audioBlob);
            transcriptRef.current = fullTranscript;
            setTranscript(fullTranscript);

            const answered = await analyzeAnswers(fullTranscript, []);
            
            const answeredMap = new Map<number, string>();
            answered.forEach(({ index, excerpt }) => {
              answeredMap.set(index, excerpt);
            });
            setAnsweredQuestions(answeredMap);
          }

          toast.success('Processing complete');
        } catch (error) {
          console.error('Final processing error:', error);
          toast.error('Failed to process recording');
        } finally {
          setIsProcessing(false);
          mediaRecorderRef.current = null;
          resolve();
        }
      };

      if (mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
      } else {
        resolve();
      }
    });
  }, [transcribeAudio, analyzeAnswers]);

  // Add answer for a single specific question
  const addSingleQuestionAnswer = useCallback(async (questionIndex: number) => {
    // Stop the single question recorder if it's running
    if (singleQuestionRecorderRef.current && singleQuestionRecorderRef.current.state !== 'inactive') {
      return new Promise<void>((resolve) => {
        const recorder = singleQuestionRecorderRef.current!;
        
        recorder.onstop = async () => {
          if (singleQuestionStreamRef.current) {
            singleQuestionStreamRef.current.getTracks().forEach(track => track.stop());
            singleQuestionStreamRef.current = null;
          }

          setIsProcessing(true);
          
          try {
            const audioBlob = new Blob(singleQuestionChunksRef.current, { type: 'audio/webm' });
            
            if (audioBlob.size > 0) {
              const questionTranscript = await transcribeAudio(audioBlob);
              
              // Add to main transcript
              const newTranscript = transcript 
                ? `${transcript}\n\n[Question ${questionIndex + 1}]: ${questionTranscript}`
                : `[Question ${questionIndex + 1}]: ${questionTranscript}`;
              setTranscript(newTranscript);
              
              // Add this question as answered with the transcript as excerpt
              setAnsweredQuestions(prev => {
                const updated = new Map(prev);
                // Use a summary of the transcript as excerpt
                const excerpt = questionTranscript.length > 150 
                  ? questionTranscript.substring(0, 147) + '...'
                  : questionTranscript;
                updated.set(questionIndex, excerpt);
                return updated;
              });
              
              toast.success('Answer recorded');
            }
          } catch (error) {
            console.error('Failed to process single question:', error);
            toast.error('Failed to process recording');
          } finally {
            setIsProcessing(false);
            singleQuestionRecorderRef.current = null;
            singleQuestionChunksRef.current = [];
            resolve();
          }
        };

        recorder.stop();
      });
    } else {
      // Start recording for single question
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            sampleRate: 16000,
          } 
        });
        
        singleQuestionStreamRef.current = stream;
        singleQuestionChunksRef.current = [];

        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : 'audio/mp4';

        const recorder = new MediaRecorder(stream, { mimeType });
        singleQuestionRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            singleQuestionChunksRef.current.push(event.data);
          }
        };

        recorder.start(1000);
        toast.success('Recording for this question...');
      } catch (error) {
        console.error('Failed to start single question recording:', error);
        toast.error('Failed to access microphone');
      }
    }
  }, [transcript, transcribeAudio]);

  return {
    isRecording,
    isProcessing,
    transcript,
    answeredQuestions,
    recordingDuration,
    startRecording,
    stopRecording,
    addSingleQuestionAnswer,
  };
}
