#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;
using System.IO;

namespace AuroraRhythm.Editor
{
    public class SaveDataCleaner : MonoBehaviour
    {
        [MenuItem("Aurora Rhythm/Clear Save Data")]
        public static void ClearSaveData()
        {
            string path = Path.Combine(Application.persistentDataPath, "UserSettings.json");
            if (File.Exists(path))
            {
                File.Delete(path);
                Debug.Log($"[Aurora Rhythm] セーブデータを削除しました: {path}");
            }
            else
            {
                Debug.Log("[Aurora Rhythm] 削除するセーブデータが見つかりませんでした。");
            }
            
            // UnityのPlayerPrefsを使っていた場合も念のためリセット
            PlayerPrefs.DeleteAll();
            PlayerPrefs.Save();
        }
        
        [MenuItem("Aurora Rhythm/Open Save Folder")]
        public static void OpenSaveFolder()
        {
            // Windowsのエクスプローラーでセーブデータのフォルダを開く
            EditorUtility.RevealInFinder(Application.persistentDataPath);
        }
    }
}
#endif
