import React, { useMemo } from 'react';
import { useFirebase } from '../lib/FirebaseContext';
import { Award, ChevronDown } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { getGradeStyles } from './SubjectStats';

interface Top20ListProps {
  onSubjectClick?: (id: string) => void;
}

export default function Top20List({ onSubjectClick }: Top20ListProps) {
  const { 
    students: STUDENTS, 
    subjects: SUBJECTS, 
    allStats: ALL_STATS,
    historicalGpas: HISTORICAL_GPAS,
    historicalUnits: HISTORICAL_UNITS
  } = useFirebase();

  // Define subjects in exact order requested: 화법과작문, 영어독해와작문, 미적분, 한국지리, 사회문화, 생활과윤리
  const orderedSubjectIds = ["speech", "read", "calc", "geo", "soc", "phi"];
  const orderedSubjects = useMemo(() => {
    return orderedSubjectIds.map(id => {
      const found = SUBJECTS.find(sub => sub.id === id);
      return found || { id, name: id === 'speech' ? '화법과작문' : id === 'read' ? '영어독해와작문' : id === 'calc' ? '미적분' : id === 'geo' ? '한국지리' : id === 'soc' ? '사회문화' : '생활과윤리', units: 3 };
    });
  }, [SUBJECTS]);

  const topStudents = useMemo(() => {
    if (!STUDENTS || STUDENTS.length === 0) return [];

    const computedList = STUDENTS.map(student => {
      const history = student.historicalGpas || HISTORICAL_GPAS[student.id] || {};
      const historicalUnitsSub = student.historicalUnits || HISTORICAL_UNITS[student.id] || {};

      const h119 = history["1-1-9"] || 0;
      const h129 = history["1-2-9"] || 0;
      const h219 = history["2-1-9"] || 0;
      const h229 = history["2-2-9"] || 0;
      const h319 = history["3-1-9"] || 0;

      // 3-1 dynamic grades calculation
      let g3_1_sum9 = 0;
      let g3_1_units = 0;

      SUBJECTS.forEach(sub => {
        const stat = ALL_STATS[sub.id]?.studentStats?.[student.id];
        if (stat && stat.score !== null && stat.grade !== null) {
          g3_1_sum9 += (stat.grade * sub.units);
          g3_1_units += sub.units;
        }
      });

      const g3_1_final_sum = g3_1_units > 0 ? g3_1_sum9 : (h319 * (historicalUnitsSub["3-1-9"] || 0));
      const g3_1_final_units = g3_1_units > 0 ? g3_1_units : (historicalUnitsSub["3-1-9"] || 0);

      // Determine units
      const units1_1 = historicalUnitsSub["1-1-9"] || (h119 > 0 ? 22 : 0);
      const units1_2 = historicalUnitsSub["1-2-9"] || (h129 > 0 ? 22 : 0);
      const units2_1 = historicalUnitsSub["2-1-9"] || (h219 > 0 ? 23 : 0);
      const units2_2 = historicalUnitsSub["2-2-9"] || (h229 > 0 ? 23 : 0);

      const units2_total = units1_1 + units1_2 + units2_1 + units2_2;
      const gradePoints2_total = 
        (h119 * units1_1) + 
        (h129 * units1_2) + 
        (h219 * units2_1) + 
        (h229 * units2_2);

      const avgUpTo2 = units2_total > 0 ? gradePoints2_total / units2_total : 0;

      const totalUnitsCount = units2_total + g3_1_final_units;
      const totalAvg9Value = totalUnitsCount > 0 
        ? (gradePoints2_total + g3_1_final_sum) / totalUnitsCount 
        : (history["전체"] || 0);

      return {
        student,
        overallAvg: totalAvg9Value,
        avgUpTo2: avgUpTo2,
      };
    });

    // Filter out invalid/empty gpa cases
    const validList = computedList.filter(item => item.overallAvg > 0);

    // Sort students (lower numerical grade points = higher ranking)
    validList.sort((a, b) => {
      if (Math.abs(a.overallAvg - b.overallAvg) < 1e-9) {
        if (Math.abs(a.avgUpTo2 - b.avgUpTo2) < 1e-9) {
          return a.student.name.localeCompare(b.student.name);
        }
        return a.avgUpTo2 - b.avgUpTo2;
      }
      return a.overallAvg - b.overallAvg;
    });

    return validList.slice(0, 20);
  }, [STUDENTS, SUBJECTS, ALL_STATS, HISTORICAL_GPAS, HISTORICAL_UNITS]);

  return (
    <div className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-amber-500/10 text-amber-400 rounded-xl border border-amber-500/20 shadow-md">
          <Award size={22} />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">상위 20명 일람표</h2>
          <p className="text-slate-400 text-sm mt-1">1학년 1학기부터 3학년 1학기(예상)까지의 전체 평균 기준 우수 학생 리스트</p>
        </div>
      </div>

      <div className="glass-card shadow-2xl shadow-black/20 overflow-hidden border border-white/10">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse table-fixed">
            <thead>
              <tr className="bg-white/5 border-b border-white/10 text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                <th className="px-1 py-3 text-center w-[45px] border-r border-white/5">순위</th>
                <th className="px-2 py-3 text-left w-[105px] border-r border-white/5">성명 (학반)</th>
                <th className="px-2 py-3 text-center w-[125px] border-r border-white/5">전체 평균 (예상)</th>
                <th className="px-2 py-3 text-center w-[95px] border-r border-white/5">2학년까지 평균</th>
                {orderedSubjects.map(sub => (
                  <th key={sub.id} className="px-1 py-3 text-center text-slate-500 border-r border-white/5 last:border-r-0 tracking-tighter w-[74px]">
                    <div className="text-[9px] text-slate-300 font-bold truncate" title={sub.name}>{sub.name}</div>
                    <div className="text-[7px] text-slate-500 font-bold mt-0.5 tracking-wider uppercase">{sub.units}단위</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {topStudents.map((item, index) => {
                const rank = index + 1;
                // Compare avgUpTo2 and overallAvg:
                // Lower numerical value means BETTER grade points.
                // If overallAvg < avgUpTo2, study rating improved! (올랐음: 파란색)
                // If overallAvg > avgUpTo2, study rating fell! (떨어졌음: 빨간색)
                const isImproved = item.overallAvg < item.avgUpTo2;
                const isFell = item.overallAvg > item.avgUpTo2;
                const changeVal = Math.abs(item.avgUpTo2 - item.overallAvg);
                const isTop3 = rank <= 3;

                return (
                  <tr key={item.student.id} className="hover:bg-white/[0.02] transition-colors group text-[10px]">
                    <td className="px-1 py-2.5 text-center border-r border-white/5">
                      {isTop3 ? (
                        <div className="flex items-center justify-center">
                          <span className={cn(
                            "w-5 h-5 rounded-full flex items-center justify-center font-bold text-[10px] shadow-sm",
                            rank === 1 ? "bg-amber-500/20 text-yellow-400 ring-1 ring-amber-500/40" :
                            rank === 2 ? "bg-slate-300/20 text-slate-300 ring-1 ring-slate-300/40" :
                            "bg-amber-700/20 text-amber-600 ring-1 ring-amber-700/40"
                          )}>
                            {rank}
                          </span>
                        </div>
                      ) : (
                        <span className="font-mono text-slate-400 font-medium">{rank}</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 border-r border-white/5 font-bold">
                      <div className="flex flex-col">
                        <span className="text-slate-200 truncate">{item.student.name}</span>
                        <span className="text-[8px] text-slate-500 font-medium mt-0.5">{item.student.class.replace("3학년 ", "")} {item.student.number}번</span>
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-center border-r border-white/5 font-mono">
                      <div className="flex items-center justify-center gap-1.5">
                        <span className="font-extrabold text-blue-400 text-[11px]">
                          {item.overallAvg.toFixed(2)}
                        </span>
                        
                        {isImproved && changeVal >= 0.005 ? (
                          <span className="font-black text-[8px] text-blue-400 bg-blue-500/10 px-1 py-0.5 rounded flex items-center transition-all leading-none">
                            ▲{changeVal.toFixed(2)}
                          </span>
                        ) : isFell && changeVal >= 0.005 ? (
                          <span className="font-black text-[8px] text-red-400 bg-red-400/10 px-1 py-0.5 rounded flex items-center transition-all leading-none">
                            ▼{changeVal.toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-slate-600 text-[8px] font-bold">
                            -
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-center border-r border-white/5 font-mono text-slate-400 font-bold text-[11px]">
                      {item.avgUpTo2.toFixed(2)}
                    </td>
                    {orderedSubjects.map(sub => {
                      const stat = ALL_STATS[sub.id]?.studentStats?.[item.student.id];
                      const grade = stat?.grade;

                      return (
                        <td key={sub.id} className="px-1 py-2.5 text-center border-r border-white/5 last:border-r-0">
                          {grade !== undefined && grade !== null ? (
                            <span className={cn(
                              "text-[9px] font-black px-1.5 py-0.5 rounded ring-1 ring-inset inline-block min-w-[32px]",
                              getGradeStyles(grade)
                            )}>
                              {grade}등급
                            </span>
                          ) : (
                            <span className="text-slate-800">-</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
