// Utility functions for file handling that can be used on both client and server

// Helper function to extract clean filename by removing timestamp prefix
export function getCleanFileName(storedFileName: string): string {
  // Remove timestamp prefix (format: 1234567890123-filename.ext)
  const match = storedFileName.match(/^\d+-(.+)$/);
  return match ? match[1] : storedFileName;
}

// Helper function to truncate file names for display
export function truncateFileName(fileName: string | undefined | null, maxLength: number = 20): string {
  if (!fileName) return 'No source file';
  const cleanName = getCleanFileName(fileName);
  return cleanName.length > maxLength ? 
    `${cleanName.substring(0, maxLength)}...` : 
    cleanName;
}
