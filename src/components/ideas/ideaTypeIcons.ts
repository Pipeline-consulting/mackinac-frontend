import { Bug, Lightbulb, ThumbsUp } from 'lucide-react';
import type { IdeaType } from '@/constants/ideaType';

/** The icon for each feedback type, wherever a type is shown or picked (PIP-394). */
export const IDEA_TYPE_ICONS: Record<IdeaType, typeof Bug> = {
  idea: Lightbulb,
  bug: Bug,
  kudos: ThumbsUp,
};
