import fs from 'fs';
import path from 'path';

interface Record {
  studentId: string;
  grade: number;
  semester: number;
  units: number;
  score: number;
}

const processCsv = (filePath: string, classNum: number) => {
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  const records: Record[] = [];

  let currentNumber = "";
  let currentName = "";
  let currentGrade = 0;
  let currentSemester = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const parts = line.split(',').map(p => p.trim());
    if (parts.length < 8) continue;

    // Skip generic headers
    if (parts[0].includes("반") && parts[0].includes("학년")) continue;
    if (parts.some(p => p.toLowerCase().includes("번호") || p.toLowerCase().includes("이름") || p.toLowerCase().includes("학년"))) continue;
    if (line.includes("합계") || line.includes("여수고등학교")) continue;

    const rowNumber = parts[0];
    const rowName = parts[1];
    const rowGradeStr = parts[2];
    const rowSemesterStr = parts[3];
    const units = parseInt(parts[6]);
    const score = parseInt(parts[7]);

    // Update state if values are provided
    if (rowNumber && !isNaN(parseInt(rowNumber))) currentNumber = rowNumber;
    if (rowName && rowName.length > 1) currentName = rowName; // length > 1 to avoid single chars or empty
    if (rowGradeStr && !isNaN(parseInt(rowGradeStr))) currentGrade = parseInt(rowGradeStr);
    if (rowSemesterStr && !isNaN(parseInt(rowSemesterStr))) currentSemester = parseInt(rowSemesterStr);

    // Only add if we have valid units and a numeric grade (score)
    if (isNaN(units) || isNaN(score) || currentGrade === 0 || currentSemester === 0) continue;

    const studentNum = parseInt(currentNumber);
    if (isNaN(studentNum)) continue;

    const studentId = `3${classNum}${studentNum.toString().padStart(2, '0')}`;

    records.push({
      studentId,
      grade: currentGrade,
      semester: currentSemester,
      units,
      score
    });
  }
  return records;
};

const getGradeFromPercentile = (percentile: number) => {
  if (percentile <= 4) return 1;
  if (percentile <= 11) return 2;
  if (percentile <= 23) return 3;
  if (percentile <= 40) return 4;
  if (percentile <= 60) return 5;
  if (percentile <= 77) return 6;
  if (percentile <= 89) return 7;
  if (percentile <= 96) return 8;
  return 9;
};

const processGrade3Scores = () => {
  const filePath = path.join(process.cwd(), 'grade3_scores.csv');
  if (!fs.existsSync(filePath)) return [];

  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  if (lines.length < 3) return [];

  const unitLine = lines[0].split(',').map(p => p.trim());
  const units = unitLine.slice(2).map(Number); // [4, 4, 4, 3, 3, 3]
  
  const headerLine = lines[1].split(',').map(p => p.trim());
  const subjects = headerLine.slice(2);

  const studentsData: any[] = [];
  for (let i = 2; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const parts = line.split(',').map(p => p.trim());
    if (parts.length < 2) continue;
    studentsData.push(parts);
  }

  const subjectResults: any = {};
  subjects.forEach((subj, idx) => {
    const scores = studentsData
      .map(s => ({ id: s[0], score: parseFloat(s[idx + 2]) }))
      .filter(s => !isNaN(s.score))
      .sort((a, b) => b.score - a.score);

    const total = scores.length;
    if (total === 0) return;

    // Handle ties for ranking
    let lastScore = -1;
    let lastRank = 0;
    scores.forEach((s, rankIdx) => {
      let rank;
      if (s.score === lastScore) {
        rank = lastRank;
      } else {
        rank = rankIdx + 1;
        lastScore = s.score;
        lastRank = rank;
      }
      
      const percentile = (rank / total) * 100;
      const grade = getGradeFromPercentile(percentile);
      if (!subjectResults[s.id]) subjectResults[s.id] = [];
      subjectResults[s.id].push({ units: units[idx], grade });
    });
  });

  const records: Record[] = [];
  studentsData.forEach(s => {
    const studentId = s[0];
    const results = subjectResults[studentId] || [];
    if (results.length === 0) return;

    results.forEach((r: any) => {
      records.push({
        studentId,
        grade: 3,
        semester: 1,
        units: r.units,
        score: r.grade
      });
    });
  });

  return records;
};

const allRecords: Record[] = [];
for (let i = 1; i <= 8; i++) {
  const filePath = path.join(process.cwd(), `class${i}.csv`);
  if (fs.existsSync(filePath)) {
    allRecords.push(...processCsv(filePath, i));
  }
}
allRecords.push(...processGrade3Scores());

const gpas: any = {};
const units: any = {};

const students = Array.from(new Set(allRecords.map(r => r.studentId)));

students.forEach(id => {
  const studentRecords = allRecords.filter(r => r.studentId === id);
  const semesters = ["1-1", "1-2", "2-1", "2-2", "3-1"];
  
  gpas[id] = {};
  units[id] = {};

  let totalSum = 0;
  let totalUnits = 0;

  semesters.forEach(sem => {
    const [g, s] = sem.split('-').map(Number);
    const semRecords = studentRecords.filter(r => r.grade === g && r.semester === s);
    
    if (semRecords.length > 0) {
      const sum = semRecords.reduce((acc, r) => acc + (r.score * r.units), 0);
      const semUnits = semRecords.reduce((acc, r) => acc + r.units, 0);
      
      // Use high precision for storage to allow accurate aggregate reconstruction
      const avg = sum / semUnits;
      
      const key = `${sem}-9`;
      gpas[id][key] = avg;
      units[id][key] = semUnits;

      totalSum += sum;
      totalUnits += semUnits;
    }
  });

  if (totalUnits > 0) {
    gpas[id]["전체"] = totalSum / totalUnits;
    units[id]["전체"] = totalUnits;
  }
});

const output = `export interface HistoricalGPA {
  [studentId: string]: {
    [semester: string]: number;
  };
}

export interface HistoricalUnits {
  [studentId: string]: {
    [semester: string]: number;
  };
}

export const HISTORICAL_GPAS: HistoricalGPA = ${JSON.stringify(gpas, null, 2)};

export const HISTORICAL_UNITS: HistoricalUnits = ${JSON.stringify(units, null, 2)};
`;

fs.writeFileSync(path.join(process.cwd(), 'src/historical_data.ts'), output);
console.log('Successfully updated src/historical_data.ts');
