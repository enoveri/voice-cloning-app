// The publishable key is meant to be public. Access is controlled by the database rules in supabase/.
export const SUPABASE_URL = "https://ucrrpqcndwkczraevpng.supabase.co";
export const SUPABASE_KEY = "sb_publishable_uMEAaxRKIliWkWCTNOTdzA_N0nc_2m-";
export const CONTACT = "https://vetelladata.com/contact";
export const LANGUAGES = [["en", "English"], ["sw", "Swahili"], ["lg", "Luganda"], ["rw", "Kinyarwanda"], ["am", "Amharic"], ["so", "Somali"], ["ar", "Arabic"], ["zh", "Chinese"], ["da", "Danish"], ["nl", "Dutch"], ["fi", "Finnish"], ["fr", "French"], ["de", "German"], ["el", "Greek"], ["he", "Hebrew"], ["hi", "Hindi"], ["it", "Italian"], ["ja", "Japanese"], ["ko", "Korean"], ["ms", "Malay"], ["no", "Norwegian"], ["pl", "Polish"], ["pt", "Portuguese"], ["ru", "Russian"], ["es", "Spanish"], ["sv", "Swedish"], ["tr", "Turkish"]];
// What the free test model speaks. The active engine decides what people can choose.
export const CORE_LANGUAGES = LANGUAGES.map((l) => l[0]).filter((id) => !["lg", "rw", "am", "so"].includes(id));
export const languageName = (id) => LANGUAGES.find((l) => l[0] === id)?.[1] || id;
export const PETALS = 32;
export const MIN_SECONDS = 8;
export const MAX_SECONDS = 32;
