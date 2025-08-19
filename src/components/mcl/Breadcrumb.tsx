import React from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { MCLChapter, MCLAct } from "@/types";

interface MCLBreadcrumbProps {
  currentChapter?: MCLChapter;
  currentAct?: MCLAct;
  onChapterClick?: () => void;
  onActClick?: () => void;
}

export function MCLBreadcrumb({ currentChapter, currentAct, onChapterClick, onActClick }: MCLBreadcrumbProps) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href="#" onClick={(e) => { e.preventDefault(); onChapterClick?.(); }}>
            Michigan Compiled Laws
          </BreadcrumbLink>
        </BreadcrumbItem>
        
        {currentChapter && (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              {currentAct ? (
                <BreadcrumbLink href="#" onClick={(e) => { e.preventDefault(); onActClick?.(); }}>
                  Chapter {currentChapter.number}: {currentChapter.title}
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage>
                  Chapter {currentChapter.number}: {currentChapter.title}
                </BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </>
        )}
        
        {currentAct && (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>
                Act {currentAct.number} of {currentAct.year}: {currentAct.title}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}