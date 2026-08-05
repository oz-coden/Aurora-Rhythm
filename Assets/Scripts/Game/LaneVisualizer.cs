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
            public GameObject leftQuad;
            public GameObject rightQuad;
        }

        private System.Collections.Generic.List<ColorSegment> _colorSegments = new System.Collections.Generic.List<ColorSegment>();
        private bool _isInitialized = false;

        private void Start()
        {
            DrawLanes();
            DrawJudgementLine();
            // Backgrounds will be created in Update when the chart is ready
        }

        private void InitAuroraBackgrounds()
        {
            if (PlayManager.Instance == null || PlayManager.Instance.CurrentChart == null) return;
            var events = PlayManager.Instance.CurrentChart.laneColorEvents;
            if (events == null || events.Count == 0)
            {
                _isInitialized = true;
                return;
            }

            float centerOffset = 3.5f;
            float leftAuroraX = (0 - centerOffset) * LaneWidth;
            float rightAuroraX = (7 - centerOffset) * LaneWidth;

            for (int i = 0; i < events.Count; i++)
            {
                var ev = events[i];
                double endTime = (i + 1 < events.Count) ? events[i + 1].time : double.PositiveInfinity;
                
                Color col;
                ColorUtility.TryParseHtmlString(ev.color, out col);

                ColorSegment seg = new ColorSegment
                {
                    startTimeMs = ev.time,
                    endTimeMs = endTime,
                    leftQuad = CreateLaneBackgroundQuad($"LeftAuroraBg_{i}", leftAuroraX, col),
                    rightQuad = CreateLaneBackgroundQuad($"RightAuroraBg_{i}", rightAuroraX, col)
                };
                
                _colorSegments.Add(seg);
            }
            _isInitialized = true;
        }

        private GameObject CreateLaneBackgroundQuad(string name, float xPos, Color color)
        {
            GameObject bgObj = GameObject.CreatePrimitive(PrimitiveType.Quad);
            bgObj.name = name;
            bgObj.transform.SetParent(transform);
            
            Destroy(bgObj.GetComponent<Collider>());
            
            // Start scaled to 0
            bgObj.transform.localScale = Vector3.zero;
            
            MeshRenderer mr = bgObj.GetComponent<MeshRenderer>();
            Material mat = new Material(Shader.Find("Sprites/Default"));
            mat.color = color;
            mr.material = mat;
            
            return bgObj;
        }

        private void Update()
        {
            if (PlayManager.Instance == null || PlayManager.Instance.CurrentChart == null) return;
            
            if (!_isInitialized)
            {
                InitAuroraBackgrounds();
            }

            if (!_isInitialized) return;

            foreach (var seg in _colorSegments)
            {
                // The visual position mapping function
                float startVisualY = (float)(TargetHitY + PlayManager.Instance.GetVisualPositionFromTime(seg.startTimeMs));
                
                float endVisualY;
                if (double.IsPositiveInfinity(seg.endTimeMs))
                {
                    endVisualY = TargetHitY + VisualLength;
                }
                else
                {
                    endVisualY = (float)(TargetHitY + PlayManager.Instance.GetVisualPositionFromTime(seg.endTimeMs));
                }

                // Clamp the bottom edge of the color segment to slightly below the judgement line
                float bottomY = Mathf.Max(TargetHitY - 2f, startVisualY);
                // Clamp the top edge to the top of the visible lane area
                float topY = Mathf.Min(TargetHitY + VisualLength, endVisualY);

                if (bottomY >= topY)
                {
                    // Segment is either fully passed (below screen) or not yet on screen
                    if (seg.leftQuad.activeSelf) seg.leftQuad.SetActive(false);
                    if (seg.rightQuad.activeSelf) seg.rightQuad.SetActive(false);
                }
                else
                {
                    if (!seg.leftQuad.activeSelf) seg.leftQuad.SetActive(true);
                    if (!seg.rightQuad.activeSelf) seg.rightQuad.SetActive(true);

                    float length = topY - bottomY;
                    float centerY = bottomY + (length / 2f);

                    Vector3 scale = new Vector3(LaneWidth, length, 1f);
                    
                    seg.leftQuad.transform.localScale = scale;
                    seg.leftQuad.transform.localPosition = new Vector3(seg.leftQuad.transform.localPosition.x, centerY, 0.1f);
                    
                    seg.rightQuad.transform.localScale = scale;
                    seg.rightQuad.transform.localPosition = new Vector3(seg.rightQuad.transform.localPosition.x, centerY, 0.1f);
                }
            }
        }
    }
}
