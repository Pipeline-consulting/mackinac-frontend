import { useState, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { supabaseFunctionUrl } from '@/lib/supabase';
import { toast } from 'sonner';

interface UseVoiceTranscriptionProps {
  onTranscript: (text: string) => void;
}

interface UseVoiceTranscriptionReturn {
  isRecording: boolean;
  isProcessing: boolean;
  recordingDuration: number;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
}

export function useVoiceTranscription({ onTranscript }: UseVoiceTranscriptionProps): UseVoiceTranscriptionReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 16000 },
      });

      streamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorder.start(1000);
      setIsRecording(true);
      setRecordingDuration(0);

      timerRef.current = window.setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);
    } catch {
      toast.error('Failed to access microphone. Please check permissions.');
    }
  }, []);

  const stopRecording = useCallback(async () => {
    return new Promise<void>((resolve) => {
      if (!mediaRecorderRef.current) {
        resolve();
        return;
      }

      const mediaRecorder = mediaRecorderRef.current;

      mediaRecorder.onstop = async () => {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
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
            const formData = new FormData();
            formData.append('audio', audioBlob, 'audio.webm');

            const { data: { session } } = await supabase.auth.getSession();
            const response = await fetch(
              supabaseFunctionUrl('groq-transcribe'),
              {
                method: 'POST',
                headers: { Authorization: `Bearer ${session?.access_token || ''}` },
                body: formData,
              }
            );

            if (!response.ok) throw new Error('Transcription failed');

            const result = await response.json();
            if (result.text) onTranscript(result.text);
          }
        } catch {
          toast.error('Failed to transcribe audio. Please try again.');
        } finally {
          setIsProcessing(false);
          mediaRecorderRef.current = null;
          audioChunksRef.current = [];
          resolve();
        }
      };

      if (mediaRecorder.state !== 'inactive') mediaRecorder.stop();
      else resolve();
    });
  }, [onTranscript]);

  return { isRecording, isProcessing, recordingDuration, startRecording, stopRecording };
}
