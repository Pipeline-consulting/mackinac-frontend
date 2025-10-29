import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

export interface EmailTemplate {
  id: string;
  name: string;
  description: string;
  component: React.ComponentType<any>;
  sampleProps: any;
}

export const renderEmailToHtml = (component: React.ComponentType<any>, props: any): string => {
  return renderToStaticMarkup(createElement(component, props));
};
