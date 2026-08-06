using UnityEngine;
using System.Collections.Generic;
using AuroraRhythm.Models;

namespace AuroraRhythm.Game
{
    public class NoteController : MonoBehaviour
    {
        public static NoteController Instance { get; private set; }

        public GameObject TapNotePrefab;
        public GameObject LongNotePrefab;

        private Queue<NoteData> _unspawnedNotes = new Queue<NoteData>();
        private List<NoteObject> _activeNotes = new List<NoteObject>();

        private List<NoteObject> _tapPool = new List<NoteObject>();
        private List<LongNoteObject> _longPool = new List<LongNoteObject>();

        // How many milliseconds in advance to spawn a note
        public double SpawnAdvanceMs = 2000.0;

        private void Awake()
        {
            Instance = this;
        }

        public void InitNotes(List<NoteData> notes)
        {
            notes.Sort((a, b) => a.time.CompareTo(b.time));
            _unspawnedNotes = new Queue<NoteData>(notes);
            _activeNotes.Clear();
        }

        private void Update()
        {
            if (PlayManager.Instance == null || !PlayManager.Instance.IsPlaying) return;

            double currentTime = PlayManager.Instance.CurrentTimeMs;

            // Spawn notes
            while (_unspawnedNotes.Count > 0 && _unspawnedNotes.Peek().time <= currentTime + SpawnAdvanceMs)
            {
                NoteData nextNote = _unspawnedNotes.Dequeue();
                SpawnNote(nextNote);
            }
        }

        private NoteObject GetPooledTapNote()
        {
            foreach (var note in _tapPool)
            {
                if (!note.gameObject.activeSelf) return note;
            }
            return CreateNewNote<NoteObject>(TapNotePrefab, _tapPool);
        }

        private LongNoteObject GetPooledLongNote()
        {
            foreach (var note in _longPool)
            {
                if (!note.gameObject.activeSelf) return note;
            }
            return CreateNewNote<LongNoteObject>(LongNotePrefab, _longPool);
        }

        private T CreateNewNote<T>(GameObject prefab, System.Collections.IList pool) where T : NoteObject
        {
            GameObject rootGo = new GameObject($"Note_{typeof(T).Name}");
            rootGo.transform.SetParent(transform);
            rootGo.transform.localPosition = Vector3.zero;

            GameObject visualGo;
            if (prefab != null)
            {
                visualGo = Instantiate(prefab, rootGo.transform);
                visualGo.transform.localPosition = Vector3.zero;
                
                var oldLong = visualGo.GetComponent<LongNoteObject>();
                if (oldLong != null) Destroy(oldLong);
                var oldTap = visualGo.GetComponent<NoteObject>();
                if (oldTap != null) Destroy(oldTap);
            }
            else
            {
                visualGo = GameObject.CreatePrimitive(PrimitiveType.Cube);
                visualGo.transform.SetParent(rootGo.transform);
                visualGo.transform.localPosition = Vector3.zero;
            }

            T noteObj = rootGo.AddComponent<T>();
            pool.Add(noteObj);
            return noteObj;
        }

        private void SpawnNote(NoteData data)
        {
            NoteObject noteObj = data.GetNoteType() == NoteType.Long ? (NoteObject)GetPooledLongNote() : (NoteObject)GetPooledTapNote();
            
            noteObj.gameObject.name = $"Note_{data.lane}_{data.time}";
            noteObj.gameObject.SetActive(true);

            float laneWidth = 1.5f; 
            Transform visualGo = noteObj.transform.GetChild(0);
            visualGo.localScale = new Vector3(data.width * laneWidth, 0.2f, 0.5f);
            
            noteObj.Init(data);
            _activeNotes.Add(noteObj);
        }

        public void OnLaneTap(int lane, double hitTimeMs)
        {
            NoteObject targetNote = null;
            double earliestTime = double.MaxValue;

            foreach (var note in _activeNotes)
            {
                bool isHit = false;
                if (note.Data.lane == 0)
                {
                    // Aurora notes are mirrored. So they cover [0, width-1] AND [7-width+1, 7]
                    if ((lane >= 0 && lane < note.Data.width) || (lane <= 7 && lane >= 7 - note.Data.width + 1))
                    {
                        isHit = true;
                    }
                }
                else
                {
                    // Normal notes cover [lane, lane+width-1]
                    if (lane >= note.Data.lane && lane < note.Data.lane + note.Data.width)
                    {
                        isHit = true;
                    }
                }

                if (isHit)
                {
                    double diff = System.Math.Abs(hitTimeMs - (note.Data.time + JudgementManager.Instance.JudgementOffsetMs));
                    if (diff <= JudgementManager.Instance.MissWindow && note.Data.time < earliestTime)
                    {
                        earliestTime = note.Data.time;
                        targetNote = note;
                    }
                }
            }

            if (targetNote != null)
            {
                targetNote.OnTap(hitTimeMs);
                if (targetNote.IsJudged)
                {
                    _activeNotes.Remove(targetNote);
                }
            }
        }

        public void OnLaneRelease(int lane, double releaseTimeMs)
        {
            foreach (var note in _activeNotes)
            {
                if (!note.IsJudged)
                {
                    bool isHit = false;
                    if (note.Data.lane == 0)
                    {
                        if ((lane >= 0 && lane < note.Data.width) || (lane <= 7 && lane >= 7 - note.Data.width + 1))
                        {
                            isHit = true;
                        }
                    }
                    else
                    {
                        if (lane >= note.Data.lane && lane < note.Data.lane + note.Data.width)
                        {
                            isHit = true;
                        }
                    }
                    
                    if (isHit)
                    {
                        note.OnRelease(releaseTimeMs);
                    }
                }
            }
            
            _activeNotes.RemoveAll(n => n.IsJudged);
        }
    }
}
