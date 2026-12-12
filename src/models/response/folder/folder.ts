/** Một cấp trên đường dẫn thư mục (từ thư mục cao nhất người gọi xem được xuống tới chính nó) */
export interface FolderPathItem {
    id: string;
    name: string;
}

export interface Folder {
    folderTestId: string;
    name: string;
    createBy: string;
    parentId: string | null;
    hasChildren: boolean;
    /** Quyền hiệu lực (đã tính kế thừa): Owner | Editable | ViewOnly */
    shareMode: string;
    path: FolderPathItem[];
}

/** Kết quả GET Folder/{id}/QuestionSets (GetAllQuestionSetByLimit) */
export interface FolderDetail {
    folderName: string;
    questionSets: {
        items: FolderQuestionSet[];
        totalCount: number;
        [key: string]: any;
    };
    path: FolderPathItem[];
    shareMode: string;
    subFolders: Folder[];
}

/** Bộ câu hỏi nằm trong thư mục (GET Folder/{id}/QuestionSets) */
export interface FolderQuestionSet {
    questionSetId: string;
    name: string;
    folderName: string;
    visibilityMode: string;
    numberOfQuestion: number;
    dateCreated: string;
    createBy: string;
}
