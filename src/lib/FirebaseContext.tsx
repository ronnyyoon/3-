import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { 
  collection, 
  getDocs, 
  doc, 
  getDocFromServer, 
  setDoc, 
  query, 
  writeBatch 
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, User } from 'firebase/auth';
import { Student, SubjectInfo, DetailedSubjectStats, CollegeAdmission } from '../types';
import { SUBJECTS as LOCAL_SUBJECTS, STUDENTS as LOCAL_STUDENTS, ALL_STATS } from '../data';
import { HISTORICAL_GPAS as LOCAL_HISTORY, HISTORICAL_UNITS as LOCAL_UNITS } from '../historical_data';
import { ADMISSIONS_DATA as LOCAL_ADMISSIONS } from '../admissions_data';

// Connection test as per guidelines
async function testConnection() {
  try {
    // Only test if we're actually logged in, or expect this to fail for public users
    if (auth.currentUser) {
      await getDocFromServer(doc(db, 'config', 'subjects'));
      console.log("Firebase connection established.");
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('offline')) {
      console.warn("Firestore client is offline.");
    }
    // We don't throw here to avoid breaking app boot
  }
}
testConnection();

interface FirebaseContextType {
  students: Student[];
  subjects: SubjectInfo[];
  historicalGpas: { [key: string]: any };
  historicalUnits: { [key: string]: any };
  admissions: CollegeAdmission[];
  allStats: { [key: string]: DetailedSubjectStats };
  isLoading: boolean;
  user: User | null;
  isLegacyAdmin: boolean;
  signIn: () => Promise<void>;
  adminLogin: (id: string, pw: string) => boolean;
  signOut: () => Promise<void>;
  updateStudent: (student: Student) => Promise<void>;
  updateSubject: (subject: SubjectInfo) => Promise<void>;
  updateAdmission: (admission: CollegeAdmission) => Promise<void>;
  updateHistory: (studentId: string, history: any) => Promise<void>;
  syncData: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextType | undefined>(undefined);

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [students, setStudents] = useState<Student[]>(LOCAL_STUDENTS);
  const [subjects, setSubjects] = useState<SubjectInfo[]>(LOCAL_SUBJECTS);
  const [historicalGpas, setHistoricalGpas] = useState<{ [key: string]: any }>(LOCAL_HISTORY);
  const [historicalUnits, setHistoricalUnits] = useState<{ [key: string]: any }>(LOCAL_UNITS);
  const [admissions, setAdmissions] = useState<CollegeAdmission[]>(LOCAL_ADMISSIONS);
  const [isLoading, setIsLoading] = useState(true);
  const [dataLoaded, setDataLoaded] = useState(true); // Set to true by default since we have local data
  const [user, setUser] = useState<User | null>(null);
  const [isLegacyAdmin, setIsLegacyAdmin] = useState(() => {
    return localStorage.getItem('isLegacyAdmin') === 'true';
  });

  const fetchIdRef = React.useRef(0);

  const signIn = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Error signing in:", error);
    }
  };

  const adminLogin = (id: string, pw: string) => {
    if (id === "여수고3학년실" && pw === "123456789") {
      setIsLegacyAdmin(true);
      localStorage.setItem('isLegacyAdmin', 'true');
      return true;
    }
    return false;
  };

  const signOut = async () => {
    try {
      await auth.signOut();
      setIsLegacyAdmin(false);
      localStorage.removeItem('isLegacyAdmin');
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const updateStudent = async (student: Student) => {
    try {
      await setDoc(doc(db, 'students', student.id), student);
      setStudents(prev => prev.map(s => s.id === student.id ? student : s));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `students/${student.id}`);
    }
  };

  const updateSubject = async (subject: SubjectInfo) => {
    try {
      await setDoc(doc(db, 'config/subjects/list', subject.id), subject);
      setSubjects(prev => prev.map(s => s.id === subject.id ? subject : s));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `config/subjects/list/${subject.id}`);
    }
  };

  const updateAdmission = async (admission: CollegeAdmission) => {
    try {
      await setDoc(doc(db, 'college_admissions', admission.id), admission);
      setAdmissions(prev => prev.map(a => a.id === admission.id ? admission : a));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `college_admissions/${admission.id}`);
    }
  };

  const updateHistory = async (studentId: string, history: any) => {
    try {
      // Extract historicalUnits if it exists in the history object (passed from edit form)
      const { historicalUnits, ...gpas } = history;
      
      const studentDoc = doc(db, 'students', studentId);
      const studentSnap = await getDocFromServer(studentDoc);
      
      if (studentSnap.exists()) {
        const studentData = studentSnap.data() as Student;
        const updatedStudent = {
          ...studentData,
          historicalGpas: gpas,
          historicalUnits: historicalUnits || studentData.historicalUnits || {}
        };
        await setDoc(studentDoc, updatedStudent);
        setStudents(prev => prev.map(s => s.id === studentId ? updatedStudent : s));
      } else {
        // Fallback for safety, though students should already exist
        await setDoc(studentDoc, { id: studentId, historicalGpas: gpas, historicalUnits: historicalUnits || {} }, { merge: true });
      }
      
      setHistoricalGpas(prev => ({ ...prev, [studentId]: gpas }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `students/${studentId} (history)`);
    }
  };

  const allStats = useMemo(() => {
    const stats: { [key: string]: DetailedSubjectStats } = {};
    if (subjects.length === 0 || students.length === 0) return ALL_STATS; // Fallback to ALL_STATS if empty

    subjects.forEach(sub => {
      const scores = students.map(s => s.scores[sub.id]).filter((s): s is number => s !== null);
      const sortedScores = [...scores].sort((a, b) => b - a);
      const total = scores.length;
      const avg = total > 0 ? (scores.reduce((a, b) => a + b, 0) / total).toFixed(1) : "0";

      const getCut = (sorted: number[], total: number, pct: number) => {
        if (total === 0) return 0;
        const idx = Math.min(Math.ceil(total * (pct / 100)) - 1, total - 1);
        return sorted[idx];
      };

      const cuts9 = {
        1: getCut(sortedScores, total, 4),
        2: getCut(sortedScores, total, 11),
        3: getCut(sortedScores, total, 23),
        4: getCut(sortedScores, total, 40),
        5: getCut(sortedScores, total, 60),
        6: getCut(sortedScores, total, 77),
        7: getCut(sortedScores, total, 89),
        8: getCut(sortedScores, total, 96),
        9: getCut(sortedScores, total, 100),
      };

      const studentStats: { [studentId: string]: any } = {};
      students.forEach(student => {
        const score = student.scores[sub.id];
        if (score !== null && score !== undefined) {
          const rank = sortedScores.filter(s => s > score).length + 1;
          const sameScoreCount = sortedScores.filter(s => s === score).length;
          const midRank = rank + (sameScoreCount - 1) / 2;

          const getGrade = (mRank: number, totalCount: number, boundaries: number[]) => {
            for (let i = 0; i < boundaries.length; i++) {
              if (mRank <= Math.ceil((totalCount * boundaries[i]) / 100)) {
                return i + 1;
              }
            }
            return boundaries.length + 1;
          };

          const grade9Boundaries = [4, 11, 23, 40, 60, 77, 89, 96];

          const grade = getGrade(midRank, total, grade9Boundaries);

          studentStats[student.id] = {
            score,
            rank,
            percentile: parseFloat(((midRank / total) * 100).toFixed(1)),
            grade,
          };
        } else {
          studentStats[student.id] = {
            score: null,
            rank: null,
            percentile: null,
            grade: null,
          };
        }
      });

      stats[sub.id] = {
        id: sub.id,
        name: sub.name,
        average: parseFloat(avg),
        totalStudents: total,
        cuts9,
        studentStats,
      };
    });
    return stats;
  }, [students, subjects]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const currentFetchId = ++fetchIdRef.current;
    
    async function fetchData() {
      if (!user) {
        setIsLoading(false);
        setDataLoaded(true);
        return;
      }

      setIsLoading(true);
      try {
        // Fetch Students
        const studentsSnap = await getDocs(collection(db, 'students'));
        const studentsList: Student[] = [];
        studentsSnap.forEach(doc => studentsList.push(doc.data() as Student));

        // Fetch Subjects
        const subjectsSnap = await getDocs(collection(db, 'subjects'));
        const subjectsList: SubjectInfo[] = [];
        subjectsSnap.forEach(doc => subjectsList.push(doc.data() as SubjectInfo));

        // Fetch Admissions
        const admissionsSnap = await getDocs(collection(db, 'admissions'));
        const admissionsList: CollegeAdmission[] = [];
        admissionsSnap.forEach(doc => admissionsList.push(doc.data() as CollegeAdmission));

        if (currentFetchId !== fetchIdRef.current) return;

        if (studentsList.length > 0) {
          setStudents(studentsList);
          // Populate historicalGpas state from student records for compatibility
          const historyMap: { [key: string]: any } = {};
          studentsList.forEach(s => {
            if (s.historicalGpas) {
              historyMap[s.id] = { 
                ...s.historicalGpas, 
                historicalUnits: s.historicalUnits || {} 
              };
            }
          });
          setHistoricalGpas(historyMap);
          
          const unitsMap: { [key: string]: any } = {};
          studentsList.forEach(s => {
            if (s.historicalUnits) {
              unitsMap[s.id] = s.historicalUnits;
            }
          });
          setHistoricalUnits(unitsMap);
        }
        if (subjectsList.length > 0) setSubjects(subjectsList);
        if (admissionsList.length > 0) setAdmissions(admissionsList);

        setDataLoaded(true);
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setIsLoading(false);
      }
    }

    fetchData();
  }, [user]);

  const syncData = async () => {
    if (!user) {
      throw new Error("파이어베이스 인증이 필요합니다. 구글 로그인을 먼저 해주세요.");
    }
    setIsLoading(true);
    try {
      const batch = writeBatch(db);

      // Map local history to students
      const enhancedStudents = LOCAL_STUDENTS.map(s => {
        const history = LOCAL_HISTORY[s.id] || {};
        const units = LOCAL_UNITS[s.id] || {};
        
        return {
          ...s,
          historicalGpas: history,
          historicalUnits: units
        };
      });

      // Students
      enhancedStudents.forEach(s => {
        batch.set(doc(db, 'students', s.id), s);
      });

      // Subjects
      LOCAL_SUBJECTS.forEach(sub => {
        batch.set(doc(db, 'subjects', sub.id), sub);
      });

      // Admissions
      LOCAL_ADMISSIONS.forEach(adm => {
        batch.set(doc(db, 'admissions', adm.id), adm);
      });

      await batch.commit();
      console.log("Data sync complete.");
      
      // Reload state
      setStudents(enhancedStudents);
      const historyMap: { [key: string]: any } = {};
      const unitsMap: { [key: string]: any } = {};
      enhancedStudents.forEach(s => {
        if (s.historicalGpas) {
          historyMap[s.id] = s.historicalGpas;
        }
        if (s.historicalUnits) {
          unitsMap[s.id] = s.historicalUnits;
        }
      });
      setHistoricalGpas(historyMap);
      setHistoricalUnits(unitsMap);
      setSubjects(LOCAL_SUBJECTS);
      setAdmissions(LOCAL_ADMISSIONS);
    } catch (error) {
      console.error("Sync failed:", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <FirebaseContext.Provider value={{ 
      students, 
      subjects, 
      historicalGpas, 
      historicalUnits,
      admissions, 
      allStats, 
      isLoading: !dataLoaded, 
      user, 
      isLegacyAdmin,
      signIn, 
      adminLogin,
      signOut,
      updateStudent,
      updateSubject,
      updateAdmission,
      updateHistory,
      syncData
    }}>
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  const context = useContext(FirebaseContext);
  if (context === undefined) {
    throw new Error('useFirebase must be used within a FirebaseProvider');
  }
  return context;
}
