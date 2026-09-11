export type PublicPolicyKind = "warranty" | "refund";

export type PublicPolicySection = {
  id: string;
  title: string;
  content: string;
  keywords: string[];
};

export type PublicPolicyDocument = {
  kind: PublicPolicyKind;
  version: string;
  title: string;
  summary: string;
  publicPath: string;
  sections: PublicPolicySection[];
};

export type PublicPolicyResult = Omit<PublicPolicyDocument, "sections"> & {
  queryMatched: boolean;
  sections: Array<Omit<PublicPolicySection, "keywords">>;
};
