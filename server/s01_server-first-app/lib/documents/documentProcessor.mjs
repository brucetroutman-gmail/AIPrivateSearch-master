 
 
import { secureFs } from '../utils/secureFileOps.mjs';
import { CollectionsUtil } from '../utils/collectionsUtil.mjs';
import path from 'path';
import { validatePath, validateFilename } from '../utils/pathValidator.mjs';

export class DocumentProcessor {
  constructor() {
    this.supportedFormats = ['.txt', '.pdf', '.docx', '.doc', '.pptx', '.ppt', '.xlsx', '.xls', '.rtf', '.html', '.htm', '.odt', '.epub', '.ods', '.key', '.odp', '.eml', '.msg', '.json', '.yaml', '.yml', '.xml', '.py', '.js', '.java', '.cpp', '.c', '.h', '.css', '.sql', '.tex', '.log', '.md', '.tsv', '.csv'];
  }
  
  async convertToMarkdown(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const filename = path.basename(filePath);
    
    console.log(`Converting ${filename} (${ext}) to markdown...`);
    
    try {
      switch (ext) {
        case '.txt':
          return await this.processText(filePath);
        case '.pdf':
          return await this.processPDF(filePath);
        case '.docx':
        case '.doc':
          return await this.processDocx(filePath);
        case '.pptx':
        case '.ppt':
          return await this.processPowerPoint(filePath);
        case '.xlsx':
        case '.xls':
          return await this.processExcel(filePath);
        case '.rtf':
          return await this.processRTF(filePath);
        case '.html':
        case '.htm':
          return await this.processHTML(filePath);
        case '.odt':
          return await this.processODT(filePath);
        case '.epub':
          return await this.processEPUB(filePath);
        case '.ods':
          return await this.processODS(filePath);
        case '.key':
        case '.odp':
          return await this.processPresentation(filePath);
        case '.eml':
        case '.msg':
          return await this.processEmail(filePath);
        case '.json':
        case '.yaml':
        case '.yml':
        case '.xml':
          return await this.processStructuredData(filePath);
        case '.py':
        case '.js':
        case '.java':
        case '.cpp':
        case '.c':
        case '.h':
        case '.css':
        case '.sql':
          return await this.processCode(filePath);
        case '.tex':
          return await this.processLaTeX(filePath);
        case '.log':
          return await this.processLog(filePath);
        case '.md':
          return await this.processMarkdown(filePath);
        case '.tsv':
        case '.csv':
          return await this.processCSV(filePath);
        default:
          return await this.processUnsupported(filePath, ext);
      }
    } catch (error) {
      console.error(`Conversion failed for ${filename}:`, error.message);
      throw error;
    }
  }

  async processText(filePath) {
    const content = await secureFs.readFile(filePath, 'utf8');
    const filename = path.basename(filePath, '.txt');
    
    return `# ${filename}\n\n${content}`;
  }

  async processPDF(filePath) {
    const filename = path.basename(filePath, '.pdf');
    try {
      // Extract text using unpdf (pure-JS PDF.js wrapper, no system binaries)
      const { extractText, getDocumentProxy } = await import('unpdf');
      const buffer = await secureFs.readFile(filePath);
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: true });

      const extractedText = (text || '').trim();
      if (extractedText.length < 10) {
        throw new Error('No text content extracted from PDF (it may be image-based/scanned and require OCR)');
      }

      return `# ${filename}\n\n${extractedText}`;
    } catch (error) {
      // Fail hard: never write the error into the document content. Log and throw
      // so the caller stops processing rather than indexing a corrupt document.
      const message = `PDF extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processDocx(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const filename = path.basename(filePath, ext);
    
    try {
      const mammoth = await import('mammoth');
      const buffer = await secureFs.readFile(filePath);
      const result = await mammoth.extractRawText({ buffer });
      return `# ${filename}\n\n${result.value.trim()}`;
    } catch (error) {
      const message = `DOCX extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processPowerPoint(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const filename = path.basename(filePath, ext);
    
    try {
      // Use LibreOffice to convert PowerPoint to text
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const tempDir = path.dirname(filePath);
      const { stdout, stderr } = await execAsync(`libreoffice --headless --convert-to txt --outdir "${tempDir}" "${filePath}"`, {
        timeout: 60000
      });
      
      const txtFile = path.join(tempDir, filename + '.txt');
      if (await secureFs.exists(txtFile)) {
        const content = await secureFs.readFile(txtFile, 'utf8');
        await secureFs.unlink(txtFile); // Clean up temp file
        return `# ${filename}\n\n${content.trim()}`;
      } else {
        throw new Error('Conversion failed - no output file created');
      }
    } catch (error) {
      const message = `PowerPoint extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processExcel(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const filename = path.basename(filePath, ext);
    
    try {
      // Use LibreOffice to convert Excel to CSV, then process
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const tempDir = path.dirname(filePath);
      const { stdout, stderr } = await execAsync(`libreoffice --headless --convert-to csv --outdir "${tempDir}" "${filePath}"`, {
        timeout: 60000
      });
      
      const csvFile = path.join(tempDir, filename + '.csv');
      if (await secureFs.exists(csvFile)) {
        const content = await secureFs.readFile(csvFile, 'utf8');
        await secureFs.unlink(csvFile); // Clean up temp file
        
        // Convert CSV to markdown table
        const lines = content.split('\n').filter(line => line.trim());
        if (lines.length > 0) {
          const headers = lines[0].split(',').map(h => h.replace(/"/g, '').trim());
          let markdown = `# ${filename}\n\n| ${headers.join(' | ')} |\n|${headers.map(() => '---').join('|')}|\n`;
          
          for (let i = 1; i < Math.min(lines.length, 101); i++) { // Limit to 100 rows
            const cells = lines[i].split(',').map(c => c.replace(/"/g, '').trim());
            markdown += `| ${cells.join(' | ')} |\n`;
          }
          
          if (lines.length > 101) {
            markdown += `\n*Note: Only first 100 rows shown. Total rows: ${lines.length - 1}*\n`;
          }
          
          return markdown;
        }
        return `# ${filename}\n\n${content.trim()}`;
      } else {
        throw new Error('Conversion failed - no output file created');
      }
    } catch (error) {
      const message = `Excel extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processRTF(filePath) {
    const filename = path.basename(filePath, '.rtf');
    
    try {
      // Use LibreOffice to convert RTF to text
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const tempDir = path.dirname(filePath);
      const { stdout, stderr } = await execAsync(`libreoffice --headless --convert-to txt --outdir "${tempDir}" "${filePath}"`, {
        timeout: 60000
      });
      
      const txtFile = path.join(tempDir, filename + '.txt');
      if (await secureFs.exists(txtFile)) {
        const content = await secureFs.readFile(txtFile, 'utf8');
        await secureFs.unlink(txtFile); // Clean up temp file
        return `# ${filename}\n\n${content.trim()}`;
      } else {
        throw new Error('Conversion failed - no output file created');
      }
    } catch (error) {
      const message = `RTF extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processHTML(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const filename = path.basename(filePath, ext);
    
    try {
      const content = await secureFs.readFile(filePath, 'utf8');
      
      // Simple HTML to text conversion - remove tags and decode entities
      let textContent = content
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '') // Remove scripts
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '') // Remove styles
        .replace(/<[^>]+>/g, ' ') // Remove HTML tags
        .replace(/&nbsp;/g, ' ') // Replace non-breaking spaces
        .replace(/&amp;/g, '&') // Decode common entities
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ') // Normalize whitespace
        .trim();
      
      return `# ${filename}\n\n${textContent}`;
    } catch (error) {
      const message = `HTML extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processODT(filePath) {
    const filename = path.basename(filePath, '.odt');
    
    try {
      // Use LibreOffice to convert ODT to text
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const tempDir = path.dirname(filePath);
      const { stdout, stderr } = await execAsync(`libreoffice --headless --convert-to txt --outdir "${tempDir}" "${filePath}"`, {
        timeout: 60000
      });
      
      const txtFile = path.join(tempDir, filename + '.txt');
      if (await secureFs.exists(txtFile)) {
        const content = await secureFs.readFile(txtFile, 'utf8');
        await secureFs.unlink(txtFile); // Clean up temp file
        return `# ${filename}\n\n${content.trim()}`;
      } else {
        throw new Error('Conversion failed - no output file created');
      }
    } catch (error) {
      const message = `ODT extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processEPUB(filePath) {
    const filename = path.basename(filePath, '.epub');
    
    try {
      // Use pandoc to convert EPUB to Markdown
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const tempDir = path.dirname(filePath);
      const outputFile = path.join(tempDir, filename + '_temp.md');
      
      const { stdout, stderr } = await execAsync(`pandoc "${filePath}" -t markdown -o "${outputFile}"`, {
        timeout: 120000 // 2 minutes for large ebooks
      });
      
      if (await secureFs.exists(outputFile)) {
        const content = await secureFs.readFile(outputFile, 'utf8');
        await secureFs.unlink(outputFile); // Clean up temp file
        return `# ${filename}\n\n${content.trim()}`;
      } else {
        throw new Error('Pandoc conversion failed - no output file created');
      }
    } catch (error) {
      const message = `EPUB extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processODS(filePath) {
    const filename = path.basename(filePath, '.ods');
    
    try {
      // Use LibreOffice to convert ODS to CSV
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const tempDir = path.dirname(filePath);
      const { stdout, stderr } = await execAsync(`libreoffice --headless --convert-to csv --outdir "${tempDir}" "${filePath}"`, {
        timeout: 60000
      });
      
      const csvFile = path.join(tempDir, filename + '.csv');
      if (await secureFs.exists(csvFile)) {
        const content = await secureFs.readFile(csvFile, 'utf8');
        await secureFs.unlink(csvFile);
        return this.csvToMarkdown(content, filename);
      } else {
        throw new Error('Conversion failed - no output file created');
      }
    } catch (error) {
      const message = `ODS extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processPresentation(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const filename = path.basename(filePath, ext);
    
    try {
      if (ext === '.key') {
        // Keynote files need special handling - not supported for text extraction.
        throw new Error('Keynote (.key) files are not supported. Export to PowerPoint (.pptx) first.');
      } else {
        // ODP files can be processed with LibreOffice
        const { exec } = await import('child_process');
        const { promisify } = await import('util');
        const execAsync = promisify(exec);
        
        const tempDir = path.dirname(filePath);
        const { stdout, stderr } = await execAsync(`libreoffice --headless --convert-to txt --outdir "${tempDir}" "${filePath}"`, {
          timeout: 60000
        });
        
        const txtFile = path.join(tempDir, filename + '.txt');
        if (await secureFs.exists(txtFile)) {
          const content = await secureFs.readFile(txtFile, 'utf8');
          await secureFs.unlink(txtFile);
          return `# ${filename}\n\n${content.trim()}`;
        } else {
          throw new Error('Conversion failed - no output file created');
        }
      }
    } catch (error) {
      const message = `Presentation extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processEmail(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const filename = path.basename(filePath, ext);
    
    try {
      const content = await secureFs.readFile(filePath, 'utf8');
      
      if (ext === '.eml') {
        return await this.processEMLFile(content, filename);
      } else if (ext === '.msg') {
        // MSG files are binary Outlook format we cannot parse to text.
        throw new Error('MSG (Outlook binary) files are not supported. Export to EML or plain text.');
      }

      throw new Error(`Unknown email format: ${ext}`);
    } catch (error) {
      const message = `Email processing failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processEMLFile(content, filename) {
    try {
      const email = this.parseEMLContent(content);
      
      let markdown = `# ${filename}\n\n`;
      
      // Email headers
      markdown += `## Email Details\n\n`;
      if (email.from) markdown += `**From:** ${email.from}\n`;
      if (email.to) markdown += `**To:** ${email.to}\n`;
      if (email.cc) markdown += `**CC:** ${email.cc}\n`;
      if (email.subject) markdown += `**Subject:** ${email.subject}\n`;
      if (email.date) markdown += `**Date:** ${email.date}\n`;
      
      // Email body
      if (email.body) {
        markdown += `\n## Message Content\n\n${email.body}`;
      }
      
      // Attachments info
      if (email.attachments && email.attachments.length > 0) {
        markdown += `\n\n## Attachments\n\n`;
        email.attachments.forEach(att => {
          markdown += `- ${att}\n`;
        });
      }
      
      return markdown;
    } catch (error) {
      const message = `EML parsing failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  parseEMLContent(content) {
    const email = {
      from: null,
      to: null,
      cc: null,
      subject: null,
      date: null,
      body: null,
      attachments: []
    };
    
    const lines = content.split('\n');
    let inHeaders = true;
    let bodyLines = [];
    let currentHeader = null;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      if (inHeaders) {
        // Empty line marks end of headers
        if (line.trim() === '') {
          inHeaders = false;
          continue;
        }
        
        // Header continuation (starts with space or tab)
        if (line.match(/^\s/) && currentHeader) {
          email[currentHeader] += ' ' + line.trim();
          continue;
        }
        
        // New header
        const headerMatch = line.match(/^([^:]+):\s*(.*)$/);
        if (headerMatch) {
          const headerName = headerMatch[1].toLowerCase();
          const headerValue = headerMatch[2];
          
          switch (headerName) {
            case 'from':
              email.from = this.cleanEmailAddress(headerValue);
              currentHeader = 'from';
              break;
            case 'to':
              email.to = this.cleanEmailAddress(headerValue);
              currentHeader = 'to';
              break;
            case 'cc':
              email.cc = this.cleanEmailAddress(headerValue);
              currentHeader = 'cc';
              break;
            case 'subject':
              email.subject = headerValue;
              currentHeader = 'subject';
              break;
            case 'date':
              email.date = headerValue;
              currentHeader = 'date';
              break;
            case 'content-disposition':
              if (headerValue.includes('attachment')) {
                const filenameMatch = headerValue.match(/filename="?([^"\n]+)"?/);
                if (filenameMatch) {
                  email.attachments.push(filenameMatch[1]);
                }
              }
              currentHeader = null;
              break;
            default:
              currentHeader = null;
          }
        }
      } else {
        // Body content
        bodyLines.push(line);
      }
    }
    
    // Process body content
    let bodyContent = bodyLines.join('\n');
    
    // Handle multipart content
    if (bodyContent.includes('Content-Type: text/plain')) {
      const plainTextMatch = bodyContent.match(/Content-Type: text\/plain[\s\S]*?\n\n([\s\S]*?)(?=\n--[\w-]+|\nContent-Type:|$)/);
      if (plainTextMatch) {
        bodyContent = plainTextMatch[1].trim();
      }
    } else if (bodyContent.includes('Content-Type: text/html')) {
      const htmlMatch = bodyContent.match(/Content-Type: text\/html[\s\S]*?\n\n([\s\S]*?)(?=\n--[\w-]+|\nContent-Type:|$)/);
      if (htmlMatch) {
        // Simple HTML to text conversion
        bodyContent = htmlMatch[1]
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/\s+/g, ' ')
          .trim();
      }
    }
    
    // Clean up body content
    bodyContent = bodyContent
      .replace(/^Content-Transfer-Encoding:.*$/gm, '')
      .replace(/^Content-Type:.*$/gm, '')
      .replace(/^--[\w-]+.*$/gm, '')
      .replace(/\n\s*\n/g, '\n\n')
      .trim();
    
    email.body = bodyContent || 'No readable content found';
    
    return email;
  }
  
  cleanEmailAddress(address) {
    if (!address) return null;
    
    // Remove angle brackets and extra whitespace
    return address
      .replace(/[<>]/g, '')
      .replace(/^\s+|\s+$/g, '')
      .replace(/\s+/g, ' ');
  }

  async processStructuredData(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const filename = path.basename(filePath, ext);
    
    try {
      const content = await secureFs.readFile(filePath, 'utf8');
      
      if (ext === '.json') {
        // Strip DocID header if present before parsing — handles both formats:
        // "DocID: xxx\n" at start, or "[\nDocID: xxx\n" inside array
        const cleanContent = content
          .replace(/^\[\s*\nDocID:\s*[^\n]+\n/, '[\n')
          .replace(/^DocID:\s*[^\n]+\n?/, '')
          .trim();
        try {
          const jsonData = JSON.parse(cleanContent);
          // Convert JSON to readable markdown
          const lines = [`# ${filename}`, ''];
          const flatten = (obj, prefix = '') => {
            for (const [key, val] of Object.entries(obj)) {
              const label = prefix ? `${prefix} / ${key}` : key;
              if (val && typeof val === 'object' && !Array.isArray(val)) {
                flatten(val, label);
              } else if (Array.isArray(val)) {
                if (val.length > 0 && typeof val[0] === 'object') {
                  // Array of objects — flatten each item
                  val.forEach((item, i) => flatten(item, label));
                } else {
                  lines.push(`**${label}**: ${val.join(', ')}`);
                }
              } else {
                lines.push(`**${label}**: ${val}`);
              }
            }
          };
          // Array of objects — group by first key if it looks like an ID field, else one paragraph per item
          if (Array.isArray(jsonData)) {
            const firstItem = jsonData[0];
            const idKey = firstItem && Object.keys(firstItem).find(k => k.toLowerCase().includes('id') || k.toLowerCase().includes('name'));
            if (idKey) {
              // Group by ID key
              const groups = {};
              jsonData.forEach(item => {
                const groupKey = item[idKey] || 'unknown';
                if (!groups[groupKey]) groups[groupKey] = [];
                groups[groupKey].push(item);
              });
              Object.entries(groups).forEach(([groupKey, items]) => {
                lines.push(`## ${idKey}: ${groupKey}`);
                items.forEach(item => {
                  Object.entries(item).forEach(([k, v]) => {
                    if (k === idKey) return; // already in heading
                    if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'object') {
                      v.forEach(subItem => {
                        Object.entries(subItem).forEach(([sk, sv]) => {
                          lines.push(`**${k} / ${sk}**: ${sv}`);
                        });
                      });
                    } else if (Array.isArray(v)) {
                      lines.push(`**${k}**: ${v.join(', ')}`);
                    } else if (v && typeof v === 'object') {
                      Object.entries(v).forEach(([sk, sv]) => lines.push(`**${k} / ${sk}**: ${sv}`));
                    } else {
                      lines.push(`**${k}**: ${v}`);
                    }
                  });
                });
                lines.push('');
              });
            } else {
              jsonData.forEach((item, i) => {
                lines.push(`## Record ${i + 1}`);
                flatten(item);
                lines.push('');
              });
            }
          } else {
            flatten(jsonData);
          }
          return lines.join('\n');
        } catch {
          // Not valid JSON — treat as plain text
          return `# ${filename}\n\n${cleanContent}`;
        }
      } else if (ext === '.yaml' || ext === '.yml') {
        return `# ${filename}\n\n\`\`\`yaml\n${content.trim()}\n\`\`\``;
      } else if (ext === '.xml') {
        return `# ${filename}\n\n\`\`\`xml\n${content.trim()}\n\`\`\``;
      }
      
      return `# ${filename}\n\n\`\`\`\n${content.trim()}\n\`\`\``;
    } catch (error) {
      const message = `Structured data extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processCode(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const filename = path.basename(filePath, ext);
    
    try {
      const content = await secureFs.readFile(filePath, 'utf8');
      const language = this.getLanguageFromExtension(ext);
      
      return `# ${filename}\n\n\`\`\`${language}\n${content.trim()}\n\`\`\``;
    } catch (error) {
      const message = `Code file extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processLaTeX(filePath) {
    const filename = path.basename(filePath, '.tex');
    
    try {
      // Use pandoc to convert LaTeX to Markdown
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const tempDir = path.dirname(filePath);
      const outputFile = path.join(tempDir, filename + '_temp.md');
      
      const { stdout, stderr } = await execAsync(`pandoc "${filePath}" -f latex -t markdown -o "${outputFile}"`, {
        timeout: 60000
      });
      
      if (await secureFs.exists(outputFile)) {
        const content = await secureFs.readFile(outputFile, 'utf8');
        await secureFs.unlink(outputFile);
        return `# ${filename}\n\n${content.trim()}`;
      } else {
        throw new Error('Pandoc conversion failed');
      }
    } catch (error) {
      const message = `LaTeX extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processLog(filePath) {
    const filename = path.basename(filePath, '.log');
    
    try {
      const content = await secureFs.readFile(filePath, 'utf8');
      return `# ${filename}\n\n\`\`\`log\n${content.trim()}\n\`\`\``;
    } catch (error) {
      const message = `Log file extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processMarkdown(filePath) {
    const filename = path.basename(filePath, '.md');
    
    try {
      const content = await secureFs.readFile(filePath, 'utf8');
      return content; // Already markdown, return as-is
    } catch (error) {
      const message = `Markdown read failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processCSV(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const filename = path.basename(filePath, ext);
    
    try {
      const content = await secureFs.readFile(filePath, 'utf8');
      return this.csvToMarkdown(content, filename, ext === '.tsv' ? '\t' : ',');
    } catch (error) {
      const message = `CSV/TSV extraction failed for "${filename}": ${error.message}`;
      console.error(message);
      throw new Error(message);
    }
  }

  async processUnsupported(filePath, ext) {
    const filename = path.basename(filePath);
    const message = `Unsupported file format "${ext}" for "${filename}"; cannot extract content.`;
    console.error(message);
    throw new Error(message);
  }

  csvToMarkdown(content, filename, delimiter = ',') {
    const lines = content.split('\n').filter(line => line.trim());
    if (lines.length === 0) {
      return `# ${filename}\n\nEmpty file.`;
    }
    
    const headers = lines[0].split(delimiter).map(h => h.replace(/"/g, '').trim());
    let markdown = `# ${filename}\n\n| ${headers.join(' | ')} |\n|${headers.map(() => '---').join('|')}|\n`;
    
    for (let i = 1; i < Math.min(lines.length, 101); i++) {
      const cells = lines[i].split(delimiter).map(c => c.replace(/"/g, '').trim());
      markdown += `| ${cells.join(' | ')} |\n`;
    }
    
    if (lines.length > 101) {
      markdown += `\n*Note: Only first 100 rows shown. Total rows: ${lines.length - 1}*\n`;
    }
    
    return markdown;
  }

  getLanguageFromExtension(ext) {
    const languageMap = {
      '.py': 'python',
      '.js': 'javascript',
      '.java': 'java',
      '.cpp': 'cpp',
      '.c': 'c',
      '.h': 'c',
      '.css': 'css',
      '.sql': 'sql'
    };
    
    return languageMap[ext] || 'text';
  }

  async convertCollectionFiles(collection) {
    const baseDir = CollectionsUtil.getCollectionsPath();
    const collectionPath = validatePath(collection, baseDir);
    const files = await secureFs.readdir(collectionPath);
    const results = [];

    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      if (this.supportedFormats.includes(ext)) {
        try {
          const safeFilename = validateFilename(file);
          const filePath = path.join(collectionPath, safeFilename);
          const markdown = await this.convertToMarkdown(filePath);
          const outputFile = safeFilename.replace(ext, '.md');
          const outputPath = path.join(collectionPath, outputFile);
          
          await secureFs.writeFile(outputPath, markdown, 'utf8');
          results.push({ original: file, converted: outputFile, success: true });
        } catch (error) {
          results.push({ original: file, error: error.message, success: false });
        }
      }
    }

    return results;
  }
}
