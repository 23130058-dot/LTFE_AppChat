//Hàm xử lý text người dùng nhập vào, chuyển từ có dấu về không dấu
function removeAccents(text: string): string {
    const lowerCaseText = text.toLowerCase();
    const splitText = lowerCaseText.normalize("NFD");
    const textWithoutMarks = splitText.replace(/[\u0300-\u036f]/g, '');
    const result = textWithoutMarks.replace(/đ/g, 'd').replace(/Đ/g, 'D');

    return result;
}

//trả về true nếu tin nhắn gốc có chứa từ khoá tin nhắn cần tìm
export function matchText(text: string, keyword: string): boolean {
    const cleanKeyword = removeAccents(keyword.trim());
    if (cleanKeyword === "") {
        return false;
    }
    const cleanText = removeAccents(text);
    return cleanText.includes(cleanKeyword);
}