import React, { useState } from "react";
import type { FormEvent } from "react";
import Navbar from "~/components/navbar";
import FileUploader from "~/components/FileUploader";
import { usePuterStore } from "~/lib/puter";
import { useNavigate } from "react-router";
import { convertPdfToImage } from "~/lib/pdf2img";
import { generateUUID } from "~/lib/utils";
import { prepareInstructions } from "../../constants";

const Upload = () => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusText, setStatusText] = useState("Processing your resume...");
  const [file, setFile] = useState<File | null>(null);
  const { auth, isLoading, fs, ai, kv } = usePuterStore();
  const navigate = useNavigate();

  const handleFileSelect = (file: File | null) => {
    setFile(file);
  };

  const handleAnalyze = async ({
    companyName,
    jobTitle,
    jobDescription,
    file,
  }: {
    companyName: string;
    jobTitle: string;
    jobDescription: string;
    file: File;
  }) => {
    try {
      setIsProcessing(true);
      setStatusText("Uploading your resume...");
      console.log("Starting upload for file:", file.name, file.type, file.size);

      const uploadedFile: any = await fs.upload([file]);
      console.log("Upload result:", uploadedFile);

      if (!uploadedFile || uploadedFile.length === 0) {
        return setStatusText("Failed to upload the resume. Please try again.");
      }

      setStatusText("Converting to image...");
      console.log("Starting PDF conversion...");
      const imageFile = await convertPdfToImage(file);
      console.log("Conversion result:", imageFile);

      if (!imageFile.file) {
        console.error("Conversion failed:", imageFile.error);
        return setStatusText(
          `Error: ${imageFile.error || "Failed to convert PDF to image"}`
        );
      }

      setStatusText("Uploading the image...");
      console.log("Uploading image:", imageFile.file.name);
      const uploadedImage: FSItem | undefined = await fs.upload([
        imageFile.file,
      ]);
      console.log("Image upload result:", uploadedImage);

      if (!uploadedImage) {
        return setStatusText("Error: Failed to upload image");
      }

      setStatusText("Preparing data...");
      const uuid = generateUUID();

      const data = {
        id: uuid,
        resumePath: uploadedFile.path,
        imagePath: uploadedImage.path,
        companyName,
        jobTitle,
        jobDescription,
        feedback: "",
      };

      console.log("Saving data with uuid:", uuid);
      await kv.set(`resume:${uuid}`, JSON.stringify(data));

      setStatusText("Analyzing...");
      console.log("Starting AI analysis...");
      const feedback: AIResponse | undefined = await ai.feedback(
        uploadedFile.path,
        prepareInstructions({ jobTitle, jobDescription })
      );
      console.log("AI feedback result:", feedback);

      if (!feedback) {
        return setStatusText("Error: Failed to analyse resume");
      }

      const feedbackText =
        typeof feedback.message.content === "string"
          ? feedback.message.content
          : feedback.message.content[0].text;

      console.log("Feedback text:", feedbackText);
      data.feedback = JSON.parse(feedbackText);
      await kv.set(`resume:${uuid}`, JSON.stringify(data));
      setStatusText("Analysis Complete! Redirecting...");
      console.log("Final data:", data);

      navigate(`/results/${uuid}`);
    } catch (error) {
      console.error("handleAnalyze error:", error);
      setStatusText(
        `Error: ${error instanceof Error ? error.message : "Something went wrong"}`
      );
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const formData = new FormData(e.currentTarget);
    const companyName = formData.get("company-name") as string;
    const jobTitle = formData.get("job-title") as string;
    const jobDescription = formData.get("job-description") as string;

    if (!file) {
      alert("Please upload your resume.");
      return;
    }

    console.log({ companyName, jobTitle, jobDescription, file });
    handleAnalyze({ companyName, jobTitle, jobDescription, file });
  };

  return (
    <main className="bg-[url('/images/bg-main.svg')] bg-cover">
      <Navbar />
      <section className="main-section">
        <div className="page-heading py-16">
          <h1>Smart Feedback for your dream job</h1>
          {isProcessing ? (
            <>
              <h2>{statusText}</h2>
              <img src="/images/resume-scan.gif" className="w-full" />
            </>
          ) : (
            <h2>Drop your resume for an ATS score and improvement tips</h2>
          )}
          {!isProcessing && (
            <form
              id="upload-form"
              onSubmit={handleSubmit}
              className="flex flex-col gap-4 mt-8"
            >
              <div className="form-div">
                <label htmlFor="company-name">Company Name</label>
                <input
                  type="text"
                  name="company-name"
                  placeholder="Company Name"
                  id="company-name"
                />
              </div>

              <div className="form-div">
                <label htmlFor="job-title">Job Title</label>
                <input
                  type="text"
                  name="job-title"
                  placeholder="Job Title"
                  id="job-title"
                />
              </div>

              <div className="form-div">
                <label htmlFor="job-description">Job Description</label>
                <textarea
                  rows={5}
                  name="job-description"
                  placeholder="Job Description"
                  id="job-description"
                />
              </div>

              <div>
                <label htmlFor="uploader">Upload Resume</label>
                <FileUploader onFileSelect={handleFileSelect} />
              </div>
              <button type="submit" className="primary-button mt-4">
                Analyse Resume
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
};

export default Upload;
