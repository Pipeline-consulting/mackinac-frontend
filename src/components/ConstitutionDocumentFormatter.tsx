import { ContentParser } from "@/components/ContentParser";

interface ConstitutionDocumentFormatterProps {
  articleName?: string;
  articleTitle?: string;
  title?: string;
  content: string;
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

export function ConstitutionDocumentFormatter({
  articleName,
  articleTitle,
  title,
  content,
  searchQuery = "",
  currentMatchIndex = 0,
  onMatchesFound,
}: ConstitutionDocumentFormatterProps) {
  return (
    <div className="mx-auto w-full max-w-[1000px]">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-foreground">
          {articleName || "Untitled Article"}
        </h1>
        {articleTitle && (
          <h2 className="text-xl font-bold text-foreground mt-2">
            {articleTitle}
          </h2>
        )}
      </div>

      {title && (
        <h3 className="text-lg font-semibold text-foreground mb-4">
          {title}
        </h3>
      )}

      <ContentParser
        content={content}
        searchQuery={searchQuery}
        currentMatchIndex={currentMatchIndex}
        onMatchesFound={onMatchesFound}
      />
    </div>
  );
}
