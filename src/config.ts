
export interface Subject {
  id: string;
  name: string;
  midtermWeight: number;
  finalWeight: number;
  performanceWeight: number;
}

export interface Config {
  schoolName: string;
  grade: string;
  primaryColor: string;
  secondaryColor: string;
  subjects: Subject[];
  notices: {
    id: string;
    title: string;
    date: string;
    content: string;
  }[];
}

export const APP_CONFIG: Config = {
  schoolName: "여수고등학교",
  grade: "3학년",
  primaryColor: "#1e3a8a", // navy-900
  secondaryColor: "#3b82f6", // blue-500
  subjects: [
    { id: "speech", name: "화법과작문", midtermWeight: 40, finalWeight: 40, performanceWeight: 20 },
    { id: "read", name: "영어독해와작문", midtermWeight: 40, finalWeight: 40, performanceWeight: 20 },
    { id: "calc", name: "미적분", midtermWeight: 40, finalWeight: 40, performanceWeight: 20 },
    { id: "geo", name: "한국지리", midtermWeight: 40, finalWeight: 40, performanceWeight: 20 },
    { id: "soc", name: "사회문화", midtermWeight: 40, finalWeight: 40, performanceWeight: 20 },
    { id: "phi", name: "생활과윤리", midtermWeight: 40, finalWeight: 40, performanceWeight: 20 },
  ],
  notices: []
};
