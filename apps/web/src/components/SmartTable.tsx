import React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent } from '@/components/ui/card';

interface ParsedTableData {
  headers: string[];
  rows: string[][];
}

interface SmartTableProps {
  data: ParsedTableData;
  className?: string;
}

export function SmartTable({ data, className = "" }: SmartTableProps) {
  const { headers, rows } = data;

  if (!headers.length || !rows.length) {
    return null;
  }

  return (
    <Card className={`w-full ${className}`}>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {headers.map((header, index) => (
                  <TableHead key={index} className="font-semibold text-foreground">
                    {header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, rowIndex) => (
                <TableRow key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <TableCell key={cellIndex} className="align-top">
                      <div className="text-sm leading-relaxed">
                        {cell}
                      </div>
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}