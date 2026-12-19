import asyncio
import os
import edge_tts

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "public", "demo_audio")
os.makedirs(OUTPUT_DIR, exist_ok=True)

VOICE = "en-US-AndrewNeural"  # Professional, confident, clear clinical narrator voice

SCENES = [
    {
        "id": "scene1_intro",
        "title": "Scene 1: Platform Overview & Diagnostic Workspace",
        "text": (
            "Welcome to the Surgical XR Teleconsultation platform—bridging post-operative "
            "patients recovering at home in spatial computing with clinicians in the surgical suite. "
            "At the center of the workspace is a patient-specific 3D anatomical model reconstructed "
            "from diagnostic CT scans, providing full spatial context across segmented organs."
        ),
    },
    {
        "id": "scene2_patient_xr",
        "title": "Scene 2: Patient XR Headset Query & 3D Annotation",
        "text": (
            "Here, the Patient XR Simulator emulates what a patient sees inside their headset. "
            "Patient Marcus Sterling, recovering from a partial hepatectomy, is experiencing focal pain. "
            "By selecting the liver and clicking Draw on Organ, Marcus outlines the exact region of "
            "discomfort directly on the liver surface. The system captures the anatomical faces and "
            "transmits the spatial contour and voice query directly to the clinical queue."
        ),
    },
    {
        "id": "scene3_doctor_intake",
        "title": "Scene 3: Real-Time Triage & Intelligent Auto-Framing",
        "text": (
            "In the surgical clinic, Dr. Chen's dashboard updates in real time. Marcus's case appears "
            "with a Needs Assessment status. Clicking his card automatically commands the camera to "
            "zoom into the exact annotation site, framing the patient's contour from an exterior surface "
            "perspective so tissue details are immediately visible."
        ),
    },
    {
        "id": "scene4_doctor_directive",
        "title": "Scene 4: Clinical Review & 3D Surgical Margin Annotation",
        "text": (
            "Dr. Chen reviews the patient's voice audio and inspects the highlighted tissue faces. "
            "To formulate a visual directive, she enters 3D Annotate mode and selects Surgical Margin. "
            "Drawing a secondary boundary directly over the 3D liver, she delineates the healing resection "
            "margin, visualising safe physical movement boundaries for the patient."
        ),
    },
    {
        "id": "scene5_conclusion",
        "title": "Scene 5: Response Submission & Workflow Completion",
        "text": (
            "The surgeon attaches her voice guidance and submits the assessment. Marcus's ticket updates "
            "to Reviewed, and the 3D viewport smoothly reverts to diagnostic orbit. With intuitive keyboard "
            "shortcuts like Escape to reset perspective and full annotation lifecycle controls, the platform "
            "delivers precision spatial telehealth for surgical recovery."
        ),
    },
]

FULL_SCRIPT = (
    SCENES[0]["text"] + "\n\n"
    "... ... ...\n\n" +
    SCENES[1]["text"] + "\n\n"
    "... ... ...\n\n" +
    SCENES[2]["text"] + "\n\n"
    "... ... ...\n\n" +
    SCENES[3]["text"] + "\n\n"
    "... ... ...\n\n" +
    SCENES[4]["text"]
)

async def generate_audio():
    print(f"Generating voiceover files with voice '{VOICE}'...")
    
    for scene in SCENES:
        filename = f"{scene['id']}.mp3"
        filepath = os.path.join(OUTPUT_DIR, filename)
        print(f"Synthesizing {filename}...")
        communicate = edge_tts.Communicate(scene["text"], VOICE, rate="-2%")
        await communicate.save(filepath)
        size_kb = os.path.getsize(filepath) / 1024
        print(f"  -> Saved {filename} ({size_kb:.1f} KB)")

    full_path = os.path.join(OUTPUT_DIR, "full_demonstration_narration.mp3")
    print("Synthesizing full combined narration...")
    communicate = edge_tts.Communicate(FULL_SCRIPT, VOICE, rate="-2%")
    await communicate.save(full_path)
    size_kb = os.path.getsize(full_path) / 1024
    print(f"  -> Saved full_demonstration_narration.mp3 ({size_kb:.1f} KB)")

    print("\nAll narration tracks successfully created in public/demo_audio/")

if __name__ == "__main__":
    asyncio.run(generate_audio())
