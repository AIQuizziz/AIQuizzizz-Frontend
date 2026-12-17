export interface QuestionSetLearner {
    displayName: string;
    isMe: boolean;
    learnCorrect: number;
    reviewStarted: number;
    reviewDue: number;
    lastActivity: string;
}

export interface QuestionSetLearners {
    totalQuestions: number;
    learners: QuestionSetLearner[];
}
