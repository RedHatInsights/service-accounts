// Mock for @redhat-cloud-services/frontend-components/DateFormat
import React from 'react';

interface DateFormatProps {
  date: number | Date | string;
  extraTitle?: string;
  type?: 'exact' | 'relative' | 'onlyDate';
}

export const DateFormat: React.FC<DateFormatProps> = ({ date, type }) => {
  const dateObj = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dateObj.getTime())) return <span>Invalid date</span>;
  const utcDateTime = dateObj.toUTCString().split(',')[1].slice(0, -7).trim();
  if (type === 'exact') return <span>{utcDateTime} UTC</span>;
  if (type === 'onlyDate') return <span>{utcDateTime.slice(0, -6)}</span>;
  return <span>{dateObj.toLocaleString()}</span>;
};

export default DateFormat;
