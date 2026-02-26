export interface ParsedTag {
  name: string;
  dataType: string;
  tagType: string;
}

export interface ParsedRung {
  number: number;
  comment: string;
  text: string;
}

export interface ParsedRoutine {
  name: string;
  type: string;
  rungs: ParsedRung[];
}

export interface ParsedL5X {
  controllerName: string;
  tags: ParsedTag[];
  routines: ParsedRoutine[];
  rawContent: string;
}

export class L5XParser {
  parse(fileContent: string): ParsedL5X {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(fileContent, 'text/xml');

    const parserError = xmlDoc.querySelector('parsererror');
    if (parserError) {
      throw new Error('Error al parsear el archivo L5X: formato XML inválido');
    }

    const controllerName = xmlDoc.querySelector('Controller')?.getAttribute('Name') || 'Unknown';
    
    const tags = this.parseTags(xmlDoc);
    const routines = this.parseRoutines(xmlDoc);

    return {
      controllerName,
      tags,
      routines,
      rawContent: fileContent,
    };
  }

  private parseTags(xmlDoc: Document): ParsedTag[] {
    const tags: ParsedTag[] = [];
    const tagElements = xmlDoc.querySelectorAll('Tags > Tag');

    tagElements.forEach((tagEl) => {
      const name = tagEl.getAttribute('Name') || '';
      const dataType = tagEl.getAttribute('DataType') || '';
      const tagType = tagEl.getAttribute('TagType') || '';

      tags.push({ name, dataType, tagType });
    });

    return tags;
  }

  private parseRoutines(xmlDoc: Document): ParsedRoutine[] {
    const routines: ParsedRoutine[] = [];
    const routineElements = xmlDoc.querySelectorAll('Routines > Routine');

    routineElements.forEach((routineEl) => {
      const name = routineEl.getAttribute('Name') || '';
      const type = routineEl.getAttribute('Type') || '';
      const rungs = this.parseRungs(routineEl);

      routines.push({ name, type, rungs });
    });

    return routines;
  }

  private parseRungs(routineEl: Element): ParsedRung[] {
    const rungs: ParsedRung[] = [];
    const rungElements = routineEl.querySelectorAll('Rung');

    rungElements.forEach((rungEl) => {
      const number = parseInt(rungEl.getAttribute('Number') || '0', 10);
      const commentEl = rungEl.querySelector('Comment');
      const textEl = rungEl.querySelector('Text');

      const comment = commentEl?.textContent?.trim() || '';
      const text = textEl?.textContent?.trim() || '';

      rungs.push({ number, comment, text });
    });

    return rungs;
  }

  toAnalysisText(parsed: ParsedL5X): string {
    let output = `# Análisis de Programa Studio 5000\n\n`;
    output += `## Controlador: ${parsed.controllerName}\n\n`;

    output += `## Tags Definidos (${parsed.tags.length} total)\n`;
    parsed.tags.forEach((tag) => {
      output += `- **${tag.name}** (${tag.dataType})\n`;
    });
    output += '\n';

    output += `## Rutinas y Lógica Ladder\n\n`;
    parsed.routines.forEach((routine) => {
      output += `### Rutina: ${routine.name} (Tipo: ${routine.type})\n\n`;
      
      routine.rungs.forEach((rung) => {
        output += `**Rung ${rung.number}:**\n`;
        if (rung.comment) {
          output += `- Comentario: ${rung.comment}\n`;
        }
        output += `- Lógica: \`${rung.text}\`\n\n`;
      });
    });

    return output;
  }
}

export async function parseL5XFile(file: File): Promise<ParsedL5X> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const parser = new L5XParser();
        const parsed = parser.parse(content);
        resolve(parsed);
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = () => {
      reject(new Error('Error al leer el archivo'));
    };

    reader.readAsText(file);
  });
}
