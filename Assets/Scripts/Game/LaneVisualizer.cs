using UnityEngine;

namespace AuroraRhythm.Game
{
    public class LaneVisualizer : MonoBehaviour
    {
        [Header("Settings")]
        public float TargetHitY = 0f;
        public float LaneWidth = 1.5f;
        public int NumberOfLanes = 8; // 0 to 7 visually (Aurora Left, 1-6, Aurora Right)
        
        [Header("Appearance")]
        public Color LineColor = new Color(1f, 1f, 1f, 0.3f);
        public float LineThickness = 0.05f;
        public Color JudgementLineColor = new Color(1f, 0.2f, 0.4f, 0.8f);
        public float JudgementLineThickness = 0.1f;

        [Header("Length")]
        public float VisualLength = 50f; // How far up the lanes extend

        private class ColorSegment
        {
            public double startTimeMs;
            public double endTimeMs;
            public MeshRenderer leftQuad;
            public MeshRenderer rightQuad;
            public float leftX;
            public float rightX;
        }

        private System.Collections.Generic.List<ColorSegment> _colorSegments = new System.Collections.Generic.List<ColorSegment>();
        private bool _isInitialized = false;

        private void Start()
        {
            DrawLanes();
            DrawJudgementLine();
            // Backgrounds will be created in Update when the chart is ready
        }

        private void DrawLanes()
        {
            // Center is between lane 3 and 4 (index 3.5)
            float centerOffset = 3.5f;

            // We need 9 lines to border 8 lanes (from index 0 to 8)
            for (int i = 0; i <= NumberOfLanes; i++)
            {
                // Calculate X position for the border
                // Left edge of lane i is at (i - 0.5)
                // Left edge of lane 0 is at -0.5. 
                // X = ((i - 0.5) - centerOffset) * LaneWidth
                float borderX = ((i - 0.5f) - centerOffset) * LaneWidth;

                GameObject lineObj = new GameObject($"LaneLine_{i}");
                lineObj.transform.SetParent(transform);
                
                LineRenderer lr = lineObj.AddComponent<LineRenderer>();
                lr.material = new Material(Shader.Find("Sprites/Default"));
                lr.startColor = LineColor;
                lr.endColor = new Color(LineColor.r, LineColor.g, LineColor.b, 0f); // Fade out at the top
                lr.startWidth = LineThickness;
                lr.endWidth = LineThickness;
                lr.positionCount = 2;
                lr.useWorldSpace = false;
                
                lr.SetPosition(0, new Vector3(borderX, TargetHitY - 2f, 0f)); // Slight extension below judgement line
                lr.SetPosition(1, new Vector3(borderX, TargetHitY + VisualLength, 0f));
                lr.sortingOrder = 0; // Lane lines on top of background
            }
        }

        private void DrawJudgementLine()
        {
            float centerOffset = 3.5f;
            float startX = (-0.5f - centerOffset) * LaneWidth; // Left edge of lane 0
            float endX = ((NumberOfLanes - 0.5f) - centerOffset) * LaneWidth; // Right edge of lane 7

            GameObject lineObj = new GameObject("JudgementLine");
            lineObj.transform.SetParent(transform);
            
            LineRenderer lr = lineObj.AddComponent<LineRenderer>();
            lr.material = new Material(Shader.Find("Sprites/Default"));
            lr.startColor = JudgementLineColor;
            lr.endColor = JudgementLineColor;
            lr.startWidth = JudgementLineThickness;
            lr.endWidth = JudgementLineThickness;
            lr.positionCount = 2;
            lr.useWorldSpace = false;
using UnityEngine;

namespace AuroraRhythm.Game
{
    public class LaneVisualizer : MonoBehaviour
    {
        [Header("Settings")]
        public float TargetHitY = 0f;
        public float LaneWidth = 1.5f;
        public int NumberOfLanes = 8; // 0 to 7 visually (Aurora Left, 1-6, Aurora Right)
        
        [Header("Appearance")]
        public Color LineColor = new Color(1f, 1f, 1f, 0.3f);
        public float LineThickness = 0.05f;
        public Color JudgementLineColor = new Color(1f, 0.2f, 0.4f, 0.8f);
        public float JudgementLineThickness = 0.1f;

        [Header("Length")]
        public float VisualLength = 50f; // How far up the lanes extend

        private class ColorSegment
        {
            public double startTimeMs;
            public double endTimeMs;
            public MeshRenderer leftQuad;
            public MeshRenderer rightQuad;
            public float leftX;
            public float rightX;
        }

        private System.Collections.Generic.List<ColorSegment> _colorSegments = new System.Collections.Generic.List<ColorSegment>();
        private bool _isInitialized = false;

        private void Start()
        {
            DrawLanes();
            DrawJudgementLine();
            // Backgrounds will be created in Update when the chart is ready
        }

        private void DrawLanes()
        {
            // Center is between lane 3 and 4 (index 3.5)
            float centerOffset = 3.5f;

            // We need 9 lines to border 8 lanes (from index 0 to 8)
            for (int i = 0; i <= NumberOfLanes; i++)
            {
                // Calculate X position for the border
                // Left edge of lane i is at (i - 0.5)
                // Left edge of lane 0 is at -0.5. 
                // X = ((i - 0.5) - centerOffset) * LaneWidth
                float borderX = ((i - 0.5f) - centerOffset) * LaneWidth;

                GameObject lineObj = new GameObject($"LaneLine_{i}");
                lineObj.transform.SetParent(transform);
                
                LineRenderer lr = lineObj.AddComponent<LineRenderer>();
                lr.material = new Material(Shader.Find("Sprites/Default"));
                lr.startColor = LineColor;
                lr.endColor = new Color(LineColor.r, LineColor.g, LineColor.b, 0f); // Fade out at the top
                lr.startWidth = LineThickness;
                lr.endWidth = LineThickness;
                lr.positionCount = 2;
                lr.useWorldSpace = false;
                
                lr.SetPosition(0, new Vector3(borderX, TargetHitY - 2f, 0f)); // Slight extension below judgement line
                lr.SetPosition(1, new Vector3(borderX, TargetHitY + VisualLength, 0f));
                lr.sortingOrder = 0; // Lane lines on top of background
            }
        }

        private void DrawJudgementLine()
        {
            float centerOffset = 3.5f;
            float startX = (-0.5f - centerOffset) * LaneWidth; // Left edge of lane 0
            float endX = ((NumberOfLanes - 0.5f) - centerOffset) * LaneWidth; // Right edge of lane 7

            GameObject lineObj = new GameObject("JudgementLine");
            lineObj.transform.SetParent(transform);
            
            LineRenderer lr = lineObj.AddComponent<LineRenderer>();
            lr.material = new Material(Shader.Find("Sprites/Default"));
            lr.startColor = JudgementLineColor;
            lr.endColor = JudgementLineColor;
            lr.startWidth = JudgementLineThickness;
            lr.endWidth = JudgementLineThickness;
            lr.positionCount = 2;
            lr.useWorldSpace = false;
            
            lr.SetPosition(0, new Vector3(startX, TargetHitY, 0f));
            lr.SetPosition(1, new Vector3(endX, TargetHitY, 0f));
            lr.sortingOrder = 1; // Judgement line on top of everything
        }

        private void InitAuroraBackgrounds()
        {
            if (PlayManager.Instance == null || PlayManager.Instance.CurrentChart == null) return;
            var events = PlayManager.Instance.CurrentChart.laneColorEvents;
            if (events == null || events.Count == 0)
            {
                Debug.LogWarning("InitAuroraBackgrounds: No laneColorEvents found in chart.");
                _isInitialized = true;
                return;
            }

            float centerOffset = 3.5f;
            float leftAuroraX = (0 - centerOffset) * LaneWidth;
            float rightAuroraX = (7 - centerOffset) * LaneWidth;
            
            double chartEndTime = PlayManager.Instance.CurrentChart.chartEndTime;

            for (int i = 0; i < events.Count; i++)
            {
                var ev = events[i];
                double endTime = (i + 1 < events.Count) ? events[i + 1].time : chartEndTime;
                if (endTime <= ev.time) continue;

                Color col = new Color(1, 1, 1, 0.5f); // fallback
                if (ColorUtility.TryParseHtmlString(ev.color, out Color parsedCol))
                {
                    col = parsedCol;
                    if (ev.color.Length <= 7) col.a = 0.5f; // Force some alpha if no alpha provided
                }

                ColorSegment seg = new ColorSegment
                {
                    startTimeMs = ev.time,
                    endTimeMs = endTime,
                    leftQuad = CreateLaneBackgroundQuad($"LeftAuroraBg_{i}", col),
                    rightQuad = CreateLaneBackgroundQuad($"RightAuroraBg_{i}", col),
                    leftX = leftAuroraX,
                    rightX = rightAuroraX
                };
                
                // Calculate static length based on timing points (assumes no complex speed changes during a single segment for simplicity, as requested by user approach)
                float startY = (float)PlayManager.Instance.GetVisualPositionFromTime(seg.startTimeMs);
                float endY = (float)PlayManager.Instance.GetVisualPositionFromTime(seg.endTimeMs);
                float length = Mathf.Max(0.1f, endY - startY);
                
                Vector3 scale = new Vector3(LaneWidth, length, 1f);
                seg.leftQuad.transform.localScale = scale;
                seg.rightQuad.transform.localScale = scale;
                
                seg.leftQuad.gameObject.SetActive(true);
                seg.rightQuad.gameObject.SetActive(true);

                _colorSegments.Add(seg);
            }

            _isInitialized = true;
        }

        private MeshRenderer CreateLaneBackgroundQuad(string name, Color color)
        {
            GameObject bgObj = GameObject.CreatePrimitive(PrimitiveType.Quad);
            bgObj.name = name;
            bgObj.transform.SetParent(transform);
            
            Destroy(bgObj.GetComponent<Collider>());
            
            MeshRenderer mr = bgObj.GetComponent<MeshRenderer>();
            Material mat = new Material(Shader.Find("Sprites/Default"));
            mat.color = color;
            mr.material = mat;
            mr.sortingOrder = -1;
            
            return mr;
        }

        private void Update()
        {
            if (!_isInitialized)
            {
                InitAuroraBackgrounds();
            }

            if (!_isInitialized) return;
            if (PlayManager.Instance == null || !PlayManager.Instance.IsPlaying) return;

            foreach (var seg in _colorSegments)
            {
                // Move the background segments downwards exactly like notes
                float bottomY = TargetHitY + (float)PlayManager.Instance.GetVisualPositionFromTime(seg.startTimeMs);
                float length = seg.leftQuad.transform.localScale.y;
                float centerY = bottomY + (length / 2f);

                // Set Z to 0.1f so it renders behind the notes and lane borders!
                seg.leftQuad.transform.localPosition = new Vector3(seg.leftX, centerY, 0.1f);
                seg.rightQuad.transform.localPosition = new Vector3(seg.rightX, centerY, 0.1f);
            }
        }
    }
}
