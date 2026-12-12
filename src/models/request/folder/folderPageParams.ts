export default interface FolderPageParams {
    pageNumber: number;
    pageSize: number;
    folderName: string;
    shareMode: string;
    /** Có thì lấy các thư mục con trực tiếp của thư mục này */
    parentId?: string;
}
