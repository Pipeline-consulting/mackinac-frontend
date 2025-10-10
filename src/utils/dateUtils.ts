import { formatDistanceToNow, differenceInDays, format } from "date-fns";

/**
 * Safely parse a date string (from UTC) to a Date object.
 * JavaScript Date automatically handles timezone conversion to local time.
 * 
 * @param dateInput - ISO 8601 date string from API (UTC) or Date object
 * @returns Date object in local timezone
 */
export function parseUTCDate(dateInput: string | Date | null | undefined): Date | null {
  if (!dateInput) return null;
  
  // If already a Date object, return it
  if (dateInput instanceof Date) {
    return dateInput;
  }
  
  try {
    let dateString = dateInput;
    
    // If the date string doesn't have a timezone indicator (Z or +/-offset),
    // treat it as UTC by appending 'Z'
    if (typeof dateString === 'string' && 
        !dateString.includes('Z') && 
        !dateString.includes('+') && 
        !dateString.includes('-', 10)) { // Allow - in date part (YYYY-MM-DD)
      dateString = dateString + 'Z';
    }
    
    // Use native Date constructor for proper UTC to local conversion
    const date = new Date(dateString);
    
    // Check if date is valid
    if (isNaN(date.getTime())) {
      console.error('Invalid date:', dateInput, '->', dateString);
      return null;
    }
    
    return date;
  } catch (error) {
    console.error('Error parsing date:', dateInput, error);
    return null;
  }
}

/**
 * Format a date for display in user's local timezone.
 * 
 * @param dateInput - ISO 8601 date string from API (UTC) or Date object
 * @param options - Intl.DateTimeFormatOptions for customization
 * @returns Formatted date string in user's local timezone
 */
export function formatLocalDate(
  dateInput: string | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = parseUTCDate(dateInput);
  if (!date) return 'Unknown date';
  
  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...options
  };
  
  return date.toLocaleDateString(undefined, defaultOptions);
}

/**
 * Format a time for display in user's local timezone.
 * 
 * @param dateInput - ISO 8601 date string from API (UTC) or Date object
 * @param options - Intl.DateTimeFormatOptions for customization
 * @returns Formatted time string in user's local timezone
 */
export function formatLocalTime(
  dateInput: string | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = parseUTCDate(dateInput);
  if (!date) return 'Unknown time';
  
  const defaultOptions: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    ...options
  };
  
  return date.toLocaleTimeString(undefined, defaultOptions);
}

/**
 * Format a date and time for display in user's local timezone.
 * 
 * @param dateInput - ISO 8601 date string from API (UTC) or Date object
 * @param options - Intl.DateTimeFormatOptions for customization
 * @returns Formatted date and time string in user's local timezone
 */
export function formatLocalDateTime(
  dateInput: string | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = parseUTCDate(dateInput);
  if (!date) return 'Unknown date';
  
  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...options
  };
  
  return date.toLocaleString(undefined, defaultOptions);
}

/**
 * Format a conversation time with relative or absolute display.
 * Shows "X minutes ago", "Today", "Yesterday", "X days ago", or full date.
 * 
 * @param dateInput - ISO 8601 date string from API (UTC) or Date object
 * @returns Human-readable time description in user's local timezone
 */
export function formatConversationTime(dateInput: string | Date | null | undefined): string {
  const date = parseUTCDate(dateInput);
  if (!date) return 'Unknown date';
  
  const now = new Date();
  const daysDiff = differenceInDays(now, date);
  
  if (daysDiff === 0) {
    const distance = formatDistanceToNow(date, { addSuffix: true });
    
    // For very recent conversations, show exact distance
    if (distance.includes('less than a minute') || distance.includes('minute')) {
      return distance;
    }
    if (distance.includes('hour')) {
      return distance;
    }
    return 'Today';
  } else if (daysDiff === 1) {
    return 'Yesterday';
  } else if (daysDiff <= 7) {
    return `${daysDiff} days ago`;
  } else {
    return format(date, 'MMM d, yyyy');
  }
}

/**
 * Format a relative time (e.g., "2 hours ago", "3 days ago").
 * 
 * @param dateInput - ISO 8601 date string from API (UTC) or Date object
 * @returns Relative time string
 */
export function formatRelativeTime(dateInput: string | Date | null | undefined): string {
  const date = parseUTCDate(dateInput);
  if (!date) return 'Unknown time';
  
  return formatDistanceToNow(date, { addSuffix: true });
}

/**
 * Format timestamp for version control display with full date and time.
 * 
 * @param date - Date object
 * @returns Formatted timestamp string in user's local timezone
 */
export function formatVersionTimestamp(date: Date): string {
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

/**
 * Get relative time for version control (shows relative time or full date if old).
 * 
 * @param date - Date object
 * @returns Human-readable time description
 */
export function getRelativeVersionTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  
  if (diffDays < 1) {
    return formatDistanceToNow(date, { addSuffix: true });
  }
  
  return formatVersionTimestamp(date);
}

